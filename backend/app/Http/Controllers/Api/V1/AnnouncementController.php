<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Api\BaseController;
use App\Http\Middleware\CacheResponse;
use App\Models\Announcement;
use App\Models\ArbiterPass;
use App\Models\User;
use App\Notifications\AppAlertNotification;
use App\Services\OrderAlertService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\Validator;

class AnnouncementController extends BaseController
{
    private const LAYOUTS = ['classic', 'columns', 'banner', 'frame', 'grid'];
    private const MAX_PHOTOS = 8;
    /**
     * Display a listing of published announcements (public).
     */
    public function index(Request $request)
    {
        $query = Announcement::active()
            ->where('audience', 'public')
            ->orderedForFeed();

        // Filter by category
        $category = $request->input('category');
        if ($category !== null) {
            $query->where('category', $category);
        }

        // Search
        $search = $request->input('search');
        if ($search !== null) {
            $query->where(function($q) use ($search) {
                $q->where('title', 'like', '%' . $search . '%')
                  ->orWhere('content', 'like', '%' . $search . '%');
            });
        }

        // Pagination
        $perPage = max(1, min((int) $request->input('per_page', 10), 100));
        $announcements = $query->paginate($perPage);

        return $this->sendResponse($announcements, 'Announcements retrieved successfully');
    }

    /**
     * Display all announcements including drafts (admin only).
     */
    public function adminIndex(Request $request)
    {
        $query = Announcement::orderByDesc('is_pinned')
            ->orderByDesc('created_at');

        if ($request->filled('category')) {
            $query->where('category', $request->input('category'));
        }

        if ($request->filled('audience')) {
            $audience = $request->input('audience');
            if (in_array($audience, ['public', 'vip_only'], true)) {
                $query->where('audience', $audience);
            }
        }

        if ($request->filled('status')) {
            $status = $request->input('status');
            if ($status === 'published') {
                $query->where('is_published', true)
                    ->where(function ($q): void {
                        $q->whereNull('expires_at')->orWhere('expires_at', '>', now());
                    });
            } elseif ($status === 'draft') {
                $query->where('is_published', false);
            } elseif ($status === 'expired') {
                $query->where('is_published', true)
                    ->whereNotNull('expires_at')
                    ->where('expires_at', '<=', now());
            } elseif ($status === 'pinned') {
                $query->where('is_pinned', true);
            }
        }

        if ($request->filled('search')) {
            $search = $request->input('search');
            $query->where(function ($q) use ($search) {
                $q->where('title', 'like', '%' . $search . '%')
                  ->orWhere('content', 'like', '%' . $search . '%');
            });
        }

        $perPage = max(1, min((int) $request->input('per_page', 50), 200));
        $announcements = $query->paginate($perPage);

        return $this->sendResponse($announcements, 'Announcements retrieved successfully');
    }

    /**
     * Display the specified announcement (public).
     */
    public function show(int|string $id)
    {
        $announcement = Announcement::active()
            ->where('audience', 'public')
            ->find($id);

        if (!$announcement) {
            return $this->sendNotFound('Announcement not found');
        }

        return $this->sendResponse($announcement, 'Announcement retrieved successfully');
    }

    /**
     * Store a newly created announcement (admin only).
     */
    public function store(Request $request)
    {
        $validator = Validator::make($request->all(), [
            'title' => 'required|string|max:255',
            'content' => 'required|string',
            'category' => 'required|in:promo,event,news,update',
            'audience' => 'nullable|in:public,vip_only',
            'layout' => 'nullable|in:' . implode(',', self::LAYOUTS),
            'featured_image' => 'nullable|string',
            'is_published' => 'boolean',
            'is_pinned' => 'boolean',
            'published_at' => 'nullable|date',
            'expires_at' => 'nullable|date',
            'new_images' => 'nullable|array|max:' . self::MAX_PHOTOS,
            'new_images.*' => 'image|mimes:jpeg,png,jpg,gif,webp|max:4096',
            'photo_manifest' => 'nullable',
        ]);

        if ($validator->fails()) {
            return $this->sendValidationError($validator->errors()->toArray());
        }

        $validated = $validator->validated();
        $isPublished = array_key_exists('is_published', $validated) ? (bool) $validated['is_published'] : false;
        $publishedAt = $validated['published_at'] ?? null;
        if ($isPublished && $publishedAt === null) {
            $publishedAt = now();
        }

        $data = [
            'title' => $validated['title'],
            'content' => $validated['content'],
            'category' => $validated['category'],
            'audience' => !empty($validated['audience']) ? $validated['audience'] : 'public',
            'layout' => !empty($validated['layout']) ? $validated['layout'] : 'classic',
            'is_published' => $isPublished,
            'is_pinned' => array_key_exists('is_pinned', $validated) ? (bool) $validated['is_pinned'] : false,
            'published_at' => $publishedAt,
            'expires_at' => $validated['expires_at'] ?? null,
            'created_by' => $request->user()->id ?? null,
        ];

        if (array_key_exists('featured_image', $validated)) {
            $data['featured_image'] = $validated['featured_image'];
        }

        $media = $this->resolveAnnouncementMedia($request, null);
        if ($media !== null) {
            $data['images'] = $media['images'];
            $data['featured_image'] = $media['featured_image'];
        }

        $announcement = Announcement::create($data);
        CacheResponse::invalidate();

        $isNotExpired = !$announcement->expires_at || $announcement->expires_at->isFuture();
        if ($announcement->is_published && $isNotExpired && $announcement->audience === 'vip_only') {
            $this->notifyActiveVipMembers($announcement);
        } elseif ($announcement->is_published && $isNotExpired && $announcement->audience === 'public') {
            $this->notifyPublicAnnouncement($announcement);
        }

        return $this->sendCreated($announcement, 'Announcement created successfully');
    }

    /**
     * Update the specified announcement (admin only).
     */
    public function update(Request $request, int|string $id)
    {
        $announcement = Announcement::find($id);

        if (!$announcement) {
            return $this->sendNotFound('Announcement not found');
        }

        $validator = Validator::make($request->all(), [
            'title' => 'sometimes|string|max:255',
            'content' => 'sometimes|string',
            'category' => 'sometimes|in:promo,event,news,update',
            'audience' => 'sometimes|in:public,vip_only',
            'layout' => 'nullable|in:' . implode(',', self::LAYOUTS),
            'featured_image' => 'nullable|string',
            'is_published' => 'boolean',
            'is_pinned' => 'boolean',
            'published_at' => 'nullable|date',
            'expires_at' => 'nullable|date',
            'new_images' => 'nullable|array|max:' . self::MAX_PHOTOS,
            'new_images.*' => 'image|mimes:jpeg,png,jpg,gif,webp|max:4096',
            'photo_manifest' => 'nullable',
        ]);

        if ($validator->fails()) {
            return $this->sendValidationError($validator->errors()->toArray());
        }

        $validated = $validator->validated();
        $data = [];
        foreach (['title', 'content', 'category', 'audience', 'featured_image', 'published_at', 'expires_at'] as $field) {
            if (array_key_exists($field, $validated)) {
                $data[$field] = $validated[$field];
            }
        }
        if (array_key_exists('layout', $validated)) {
            $data['layout'] = !empty($validated['layout']) ? $validated['layout'] : 'classic';
        }
        if (array_key_exists('is_published', $validated)) {
            $data['is_published'] = (bool) $validated['is_published'];
        }
        if (array_key_exists('is_pinned', $validated)) {
            $data['is_pinned'] = (bool) $validated['is_pinned'];
        }
        if (($data['is_published'] ?? false) === true && empty($data['published_at']) && !$announcement->published_at) {
            $data['published_at'] = now();
        }

        $media = $this->resolveAnnouncementMedia($request, $announcement);
        if ($media !== null) {
            $data['images'] = $media['images'];
            $data['featured_image'] = $media['featured_image'];
        }

        $wasVipPublished = $announcement->is_published && $announcement->audience === 'vip_only';
        $wasPublicPublished = $announcement->is_published && $announcement->audience === 'public';
        $announcement->update($data);
        CacheResponse::invalidate();

        $isNotExpired = !$announcement->expires_at || $announcement->expires_at->isFuture();
        if (!$wasVipPublished && $announcement->is_published && $isNotExpired && $announcement->audience === 'vip_only') {
            $this->notifyActiveVipMembers($announcement);
        } elseif (!$wasPublicPublished && $announcement->is_published && $isNotExpired && $announcement->audience === 'public') {
            $this->notifyPublicAnnouncement($announcement);
        }

        return $this->sendResponse($announcement, 'Announcement updated successfully');
    }

    private function notifyActiveVipMembers(Announcement $announcement): void
    {
        try {
            $orderAlerts = app(OrderAlertService::class);
            $passes = ArbiterPass::with('user.customerProfile')
                ->where('status', ArbiterPass::STATUS_ACTIVE)
                ->where(function ($q) {
                    $q->whereNull('expires_at')->orWhere('expires_at', '>', now());
                })
                ->get();

            $alert = new AppAlertNotification(
                title: 'VIP Exclusive · ' . $announcement->title,
                message: 'A new Arbiter Pass member perk or release has just been posted.',
                type: 'vip_perk',
                actionUrl: '/account/arbiter-pass',
                actionLabel: 'View VIP Perk',
                tag: 'vip-announcement-' . $announcement->id,
                data: ['announcement_id' => $announcement->id],
            );

            foreach ($passes as $pass) {
                $user = $pass->user;
                if (!$user) {
                    continue;
                }
                if (!$orderAlerts->getPreferencesForUser($user)['loyalty_and_vip']) {
                    continue;
                }
                $user->notifyNow($alert);
            }
        } catch (\Throwable $e) {
            Log::warning('Failed to notify VIP members of announcement', ['error' => $e->getMessage()]);
        }
    }

    private function notifyPublicAnnouncement(Announcement $announcement): void
    {
        try {
            $orderAlerts = app(OrderAlertService::class);
            $categoryLabel = ucfirst((string) $announcement->category);
            $alert = new AppAlertNotification(
                title: "New {$categoryLabel} · {$announcement->title}",
                message: 'Check out the latest update from Arbiter Coffee Shop.',
                type: 'announcement',
                actionUrl: '/news?post=' . $announcement->id,
                actionLabel: 'Read Update',
                tag: 'announcement-' . $announcement->id,
                data: ['announcement_id' => $announcement->id, 'category' => $announcement->category],
            );

            User::whereHas('roles', function ($q): void {
                $q->where('name', 'customer');
            })->with('customerProfile')->chunkById(200, function ($users) use ($orderAlerts, $alert): void {
                foreach ($users as $user) {
                    if (!$user instanceof User) {
                        continue;
                    }
                    if (!$orderAlerts->getPreferencesForUser($user)['announcements_and_promos']) {
                        continue;
                    }
                    $user->notifyNow($alert);
                }
            });
        } catch (\Throwable $e) {
            Log::warning('Failed to notify customers of announcement', ['error' => $e->getMessage()]);
        }
    }

    /**
     * Resolve uploaded photos and manifest ordering for an announcement.
     *
     * Returns null when the request does not include any media instructions,
     * preserving existing images on partial updates (e.g. publish toggles).
     *
     * @return array{images: array<int, string>, featured_image: string|null}|null
     */
    private function resolveAnnouncementMedia(Request $request, ?Announcement $existing): ?array
    {
        $hasManifest = $request->exists('photo_manifest');
        $uploadedFiles = $request->file('new_images', []);
        if (!is_array($uploadedFiles)) {
            $uploadedFiles = $uploadedFiles ? [$uploadedFiles] : [];
        }
        $hasNewImages = count($uploadedFiles) > 0;

        if (!$hasManifest && !$hasNewImages) {
            return null;
        }

        $storedNewUrls = [];
        foreach (array_values($uploadedFiles) as $file) {
            if (!$file || !$file->isValid()) {
                continue;
            }
            $ext = strtolower($file->getClientOriginalExtension() ?: 'jpg');
            $filename = time() . '_' . uniqid() . '.' . $ext;
            $path = $file->storeAs('announcements', $filename, 'public');
            $storedNewUrls[] = '/storage/' . $path;
        }

        $previousUrls = [];
        if ($existing) {
            if (is_array($existing->images)) {
                foreach ($existing->images as $url) {
                    if (is_string($url) && $url !== '') {
                        $previousUrls[] = $url;
                    }
                }
            }
            if (is_string($existing->featured_image) && $existing->featured_image !== '' && !in_array($existing->featured_image, $previousUrls, true)) {
                $previousUrls[] = $existing->featured_image;
            }
        }

        $finalUrls = [];
        if ($hasManifest) {
            $rawManifest = $request->input('photo_manifest');
            if (is_string($rawManifest)) {
                $decoded = json_decode($rawManifest, true);
                $manifest = is_array($decoded) ? $decoded : [];
            } elseif (is_array($rawManifest)) {
                $manifest = $rawManifest;
            } else {
                $manifest = [];
            }

            foreach ($manifest as $token) {
                if (!is_string($token)) {
                    continue;
                }
                if (str_starts_with($token, 'existing:')) {
                    $url = substr($token, strlen('existing:'));
                    if ($url !== '' && in_array($url, $previousUrls, true) && !in_array($url, $finalUrls, true)) {
                        $finalUrls[] = $url;
                    }
                } elseif (str_starts_with($token, 'new:')) {
                    $idxStr = substr($token, strlen('new:'));
                    if (ctype_digit($idxStr)) {
                        $idx = (int) $idxStr;
                        if (isset($storedNewUrls[$idx]) && !in_array($storedNewUrls[$idx], $finalUrls, true)) {
                            $finalUrls[] = $storedNewUrls[$idx];
                        }
                    }
                }
            }
        } else {
            $finalUrls = $storedNewUrls;
        }

        $finalUrls = array_values(array_slice($finalUrls, 0, self::MAX_PHOTOS));

        if ($existing) {
            foreach ($previousUrls as $oldUrl) {
                if (!in_array($oldUrl, $finalUrls, true) && str_starts_with($oldUrl, '/storage/announcements/')) {
                    $diskPath = ltrim(substr($oldUrl, strlen('/storage/')), '/');
                    if ($diskPath !== '') {
                        Storage::disk('public')->delete($diskPath);
                    }
                }
            }
        }

        // Clean up any newly uploaded files that were excluded by manifest or max limit.
        foreach ($storedNewUrls as $newUrl) {
            if (!in_array($newUrl, $finalUrls, true) && str_starts_with($newUrl, '/storage/announcements/')) {
                $diskPath = ltrim(substr($newUrl, strlen('/storage/')), '/');
                if ($diskPath !== '') {
                    Storage::disk('public')->delete($diskPath);
                }
            }
        }

        return [
            'images' => $finalUrls,
            'featured_image' => $finalUrls[0] ?? null,
        ];
    }

    /**
     * Remove the specified announcement (admin only).
     */
    public function destroy(int|string $id)
    {
        $announcement = Announcement::find($id);

        if (!$announcement) {
            return $this->sendNotFound('Announcement not found');
        }

        $mediaUrls = [];
        if (is_array($announcement->images)) {
            foreach ($announcement->images as $url) {
                if (is_string($url) && $url !== '') {
                    $mediaUrls[] = $url;
                }
            }
        }
        if (is_string($announcement->featured_image) && $announcement->featured_image !== '') {
            $mediaUrls[] = $announcement->featured_image;
        }
        foreach (array_unique($mediaUrls) as $url) {
            if (str_starts_with($url, '/storage/announcements/')) {
                $diskPath = ltrim(substr($url, strlen('/storage/')), '/');
                if ($diskPath !== '') {
                    Storage::disk('public')->delete($diskPath);
                }
            }
        }

        $announcement->images = null;
        $announcement->featured_image = null;
        $announcement->save();
        $announcement->delete();
        CacheResponse::invalidate();

        return $this->sendResponse(null, 'Announcement deleted successfully');
    }
}
