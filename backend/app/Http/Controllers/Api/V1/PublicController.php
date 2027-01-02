<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Middleware\CacheResponse;
use App\Models\SystemConfig;
use App\Services\ArbiterPassService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

class PublicController extends Controller
{
    /**
     * Get operating hours (admin-customizable)
     * GET /api/v1/settings/operating-hours
     */
    public function getOperatingHours(): JsonResponse
    {
        $operatingHours = SystemConfig::getValue('operating_hours', [
            'monday' => ['open' => '00:00', 'close' => '00:00', 'is_open' => false],
            'tuesday' => ['open' => '09:00', 'close' => '21:00', 'is_open' => true],
            'wednesday' => ['open' => '09:00', 'close' => '21:00', 'is_open' => true],
            'thursday' => ['open' => '09:00', 'close' => '21:00', 'is_open' => true],
            'friday' => ['open' => '09:00', 'close' => '21:00', 'is_open' => true],
            'saturday' => ['open' => '09:00', 'close' => '21:00', 'is_open' => true],
            'sunday' => ['open' => '09:00', 'close' => '21:00', 'is_open' => true],
        ]);

        return $this->sendResponse($operatingHours, 'Operating hours retrieved successfully');
    }

    /**
     * Get contact information (admin-customizable)
     * GET /api/v1/settings/contact-info
     */
    public function getContactInfo(): JsonResponse
    {
        $contactInfo = SystemConfig::getValue('contact_info', [
            'phone' => '0977 278 8903',
            'email' => 'arbitercoffee.ph@gmail.com',
            'address' => [
                'street' => 'Behind House, 146 Bagong Bayan 2',
                'city' => 'Bongabong',
                'province' => 'Oriental Mindoro',
                'postal_code' => '5211',
                'country' => 'Philippines',
            ],
            'social_media' => [
                'facebook' => 'https://www.facebook.com/profile.php?id=100085413528378',
                'instagram' => 'https://instagram.com/arbitercoffee.ph',
                'tiktok' => 'https://tiktok.com/@arbitercoffee.ph',
            ],
            'map_coordinates' => [
                'latitude' => 12.751724280270828,
                'longitude' => 121.48253475276138,
            ],
        ]);

        if (is_array($contactInfo)) {
            $fee = SystemConfig::getValue('delivery_fee', 50.00);
            $contactInfo['delivery_fee'] = is_numeric($fee) ? max(0.0, (float) $fee) : 50.00;

            $gcash = SystemConfig::getValue('gcash_payment', []);
            if (is_string($gcash) && $gcash !== '') {
                $decoded = json_decode($gcash, true);
                $gcash = is_array($decoded) ? $decoded : [];
            }
            $gcashArr = is_array($gcash) ? $gcash : [];
            $contactInfo['gcash_number'] = (isset($gcashArr['number']) && is_string($gcashArr['number']) && trim($gcashArr['number']) !== '')
                ? trim($gcashArr['number'])
                : (string) ($contactInfo['phone'] ?? '0977 278 8903');
            $contactInfo['gcash_account_name'] = (isset($gcashArr['account_name']) && is_string($gcashArr['account_name']) && trim($gcashArr['account_name']) !== '')
                ? trim($gcashArr['account_name'])
                : 'Cyril Fregian Eson';

            $arbiterPassCfg = app(ArbiterPassService::class)->getConfig();
            $contactInfo['arbiter_pass'] = [
                'spend_threshold' => $arbiterPassCfg['spend_threshold'],
                'discount_percent' => $arbiterPassCfg['discount_percent'],
                'validity_months' => $arbiterPassCfg['validity_months'],
            ];

            $contactInfo['combo_set'] = app(\App\Services\ComboSetService::class)->getPublicPayload();
        }

        return $this->sendResponse($contactInfo, 'Contact information retrieved successfully');
    }

    /**
     * Get team members list (admin-customizable)
     * GET /api/v1/team-members
     */
    public function getTeamMembers(): JsonResponse
    {
        $teamMembers = SystemConfig::getValue('team_members', []);
        if (!is_array($teamMembers)) {
            $teamMembers = [];
        }

        // Sort by order
        usort($teamMembers, function ($a, $b) {
            return ($a['order'] ?? 999) <=> ($b['order'] ?? 999);
        });

        return $this->sendResponse($teamMembers, 'Team members retrieved successfully');
    }

    /**
     * Get company timeline/milestones (admin-customizable)
     * GET /api/v1/company-timeline
     */
    public function getCompanyTimeline(): JsonResponse
    {
        $timeline = SystemConfig::getValue('company_timeline', []);
        if (!is_array($timeline)) {
            $timeline = [];
        }

        // Sort by order (chronological)
        usort($timeline, function ($a, $b) {
            return ($a['order'] ?? 999) <=> ($b['order'] ?? 999);
        });

        return $this->sendResponse($timeline, 'Company timeline retrieved successfully');
    }

    /**
     * Update team members (admin only)
     * PUT /api/v1/admin/team-members
     */
    public function updateTeamMembers(\Illuminate\Http\Request $request): JsonResponse
    {
        $validated = $request->validate([
            'team'                      => 'required|array|min:1',
            'team.*.name'               => 'required|string|max:120',
            'team.*.position'           => 'required|string|max:120',
            'team.*.bio'                => 'required|string|max:500',
            'team.*.photo_url'          => 'nullable|string|max:255',
            'team.*.specialties'        => 'nullable|array',
            'team.*.specialties.*'      => 'string|max:80',
            'team.*.order'              => 'nullable|integer',
        ]);

        $items = array_values($validated['team']);
        foreach ($items as $i => &$item) {
            $item['id']        = $i + 1;
            $item['order']     = $item['order'] ?? ($i + 1);
            $item['photo_url'] = $item['photo_url'] ?? '';
            $item['specialties'] = $item['specialties'] ?? [];
        }
        unset($item);

        usort($items, fn ($a, $b) => $a['order'] <=> $b['order']);

        SystemConfig::setValue('team_members', $items, 'json', 'Team members displayed on About page');
        CacheResponse::invalidate();

        return $this->sendResponse($items, 'Team members updated successfully');
    }

    /**
     * Update company timeline (admin only)
     * PUT /api/v1/admin/company-timeline
     */
    public function updateCompanyTimeline(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'timeline'                  => 'required|array|min:1',
            'timeline.*.id'             => 'nullable|integer|min:1',
            'timeline.*.year'           => 'required|integer|min:1900|max:2100',
            'timeline.*.date_label'     => 'nullable|string|max:40',
            'timeline.*.category'       => 'nullable|in:origin,opening,award,menu,community,expansion,digital',
            'timeline.*.highlight'      => 'nullable|string|max:60',
            'timeline.*.title'          => 'required|string|max:120',
            'timeline.*.description'    => 'required|string|max:600',
            'timeline.*.image_url'      => 'nullable|string|max:255',
            'timeline.*.order'          => 'nullable|integer',
        ]);

        $items = array_values($validated['timeline']);
        $usedIds = [];
        foreach ($items as $i => &$item) {
            $candidateId = isset($item['id']) ? (int) $item['id'] : 0;
            if ($candidateId <= 0 || in_array($candidateId, $usedIds, true)) {
                $candidateId = $i + 1;
                while (in_array($candidateId, $usedIds, true)) {
                    $candidateId++;
                }
            }
            $usedIds[] = $candidateId;
            $item['id']          = $candidateId;
            $item['order']       = isset($item['order']) ? (int) $item['order'] : ($i + 1);
            $item['date_label']  = isset($item['date_label']) && trim((string) $item['date_label']) !== ''
                ? trim((string) $item['date_label'])
                : null;
            $item['category']    = isset($item['category']) && trim((string) $item['category']) !== ''
                ? trim((string) $item['category'])
                : null;
            $item['highlight']   = isset($item['highlight']) && trim((string) $item['highlight']) !== ''
                ? trim((string) $item['highlight'])
                : null;
            $item['image_url']   = isset($item['image_url']) ? trim((string) $item['image_url']) : '';
        }
        unset($item);

        usort($items, fn ($a, $b) => ($a['order'] ?? 999) <=> ($b['order'] ?? 999));

        SystemConfig::setValue('company_timeline', $items, 'json', 'Company journey milestones');
        CacheResponse::invalidate();

        return $this->sendResponse($items, 'Timeline updated successfully');
    }

    /* ─── Individual Timeline CRUD ──────────────────────────────── */

    /**
     * Create a single timeline entry (admin only)
     * POST /api/v1/admin/company-timeline
     */
    public function createTimelineEntry(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'year'        => 'required|integer|min:1900|max:2100',
            'date_label'  => 'nullable|string|max:40',
            'category'    => 'nullable|in:origin,opening,award,menu,community,expansion,digital',
            'highlight'   => 'nullable|string|max:60',
            'title'       => 'required|string|max:120',
            'description' => 'required|string|max:600',
            'image_url'   => 'nullable|string|max:255',
            'image'       => 'nullable|image|mimes:jpeg,jpg,png,webp|max:5120',
            'order'       => 'nullable|integer',
        ]);

        $timeline = SystemConfig::getValue('company_timeline', []);
        if (!is_array($timeline)) {
            $timeline = [];
        }
        $maxId = collect($timeline)->max('id') ?? 0;

        $imageUrl = isset($validated['image_url']) ? trim((string) $validated['image_url']) : '';
        if ($request->hasFile('image')) {
            $imageUrl = $this->storeTimelineImage($request->file('image'));
        }

        $entry = [
            'id'          => (int) $maxId + 1,
            'year'        => (int) $validated['year'],
            'date_label'  => isset($validated['date_label']) && trim((string) $validated['date_label']) !== ''
                ? trim((string) $validated['date_label'])
                : null,
            'category'    => isset($validated['category']) && trim((string) $validated['category']) !== ''
                ? trim((string) $validated['category'])
                : null,
            'highlight'   => isset($validated['highlight']) && trim((string) $validated['highlight']) !== ''
                ? trim((string) $validated['highlight'])
                : null,
            'title'       => trim((string) $validated['title']),
            'description' => trim((string) $validated['description']),
            'image_url'   => $imageUrl,
            'order'       => isset($validated['order']) ? (int) $validated['order'] : (count($timeline) + 1),
        ];

        $timeline[] = $entry;

        usort($timeline, fn ($a, $b) => ($a['order'] ?? 999) <=> ($b['order'] ?? 999));
        SystemConfig::setValue('company_timeline', $timeline, 'json', 'Company journey milestones');
        CacheResponse::invalidate();

        return $this->sendResponse($entry, 'Timeline entry created successfully');
    }

    /**
     * Update a single timeline entry by id (admin only)
     * PUT|POST /api/v1/admin/company-timeline/{id}
     */
    public function updateTimelineEntry(Request $request, int|string $id): JsonResponse
    {
        $validated = $request->validate([
            'year'         => 'required|integer|min:1900|max:2100',
            'date_label'   => 'nullable|string|max:40',
            'category'     => 'nullable|in:origin,opening,award,menu,community,expansion,digital',
            'highlight'    => 'nullable|string|max:60',
            'title'        => 'required|string|max:120',
            'description'  => 'required|string|max:600',
            'image_url'    => 'nullable|string|max:255',
            'image'        => 'nullable|image|mimes:jpeg,jpg,png,webp|max:5120',
            'remove_image' => 'nullable|boolean',
            'order'        => 'nullable|integer',
        ]);

        $timeline = SystemConfig::getValue('company_timeline', []);
        if (!is_array($timeline)) {
            $timeline = [];
        }

        $updatedEntry = null;
        foreach ($timeline as &$entry) {
            if ((int) ($entry['id'] ?? 0) === (int) $id) {
                $previousImageUrl = isset($entry['image_url']) && is_string($entry['image_url'])
                    ? $entry['image_url']
                    : '';
                $nextImageUrl = array_key_exists('image_url', $validated)
                    ? trim((string) ($validated['image_url'] ?? ''))
                    : $previousImageUrl;

                if ($request->boolean('remove_image')) {
                    $this->deleteManagedTimelineImage($previousImageUrl);
                    $nextImageUrl = '';
                }

                if ($request->hasFile('image')) {
                    $this->deleteManagedTimelineImage($previousImageUrl);
                    $nextImageUrl = $this->storeTimelineImage($request->file('image'));
                } elseif ($previousImageUrl !== '' && $nextImageUrl !== $previousImageUrl) {
                    $this->deleteManagedTimelineImage($previousImageUrl);
                }

                $entry = array_merge($entry, [
                    'id'          => (int) $id,
                    'year'        => (int) $validated['year'],
                    'date_label'  => array_key_exists('date_label', $validated)
                        ? (trim((string) ($validated['date_label'] ?? '')) ?: null)
                        : ($entry['date_label'] ?? null),
                    'category'    => array_key_exists('category', $validated)
                        ? (trim((string) ($validated['category'] ?? '')) ?: null)
                        : ($entry['category'] ?? null),
                    'highlight'   => array_key_exists('highlight', $validated)
                        ? (trim((string) ($validated['highlight'] ?? '')) ?: null)
                        : ($entry['highlight'] ?? null),
                    'title'       => trim((string) $validated['title']),
                    'description' => trim((string) $validated['description']),
                    'image_url'   => $nextImageUrl,
                    'order'       => isset($validated['order']) ? (int) $validated['order'] : ($entry['order'] ?? 999),
                ]);

                $updatedEntry = $entry;
                break;
            }
        }
        unset($entry);

        if ($updatedEntry === null) {
            return response()->json(['success' => false, 'message' => 'Timeline entry not found'], 404);
        }

        usort($timeline, fn ($a, $b) => ($a['order'] ?? 999) <=> ($b['order'] ?? 999));
        SystemConfig::setValue('company_timeline', $timeline, 'json', 'Company journey milestones');
        CacheResponse::invalidate();

        return $this->sendResponse($updatedEntry, 'Timeline entry updated successfully');
    }

    /**
     * Delete a single timeline entry by id (admin only)
     * DELETE /api/v1/admin/company-timeline/{id}
     */
    public function deleteTimelineEntry(int|string $id): JsonResponse
    {
        $timeline = SystemConfig::getValue('company_timeline', []);
        if (!is_array($timeline)) {
            $timeline = [];
        }

        $deletedImageUrl = null;
        $filtered = [];
        foreach ($timeline as $entry) {
            if ((int) ($entry['id'] ?? 0) === (int) $id) {
                $deletedImageUrl = isset($entry['image_url']) && is_string($entry['image_url'])
                    ? $entry['image_url']
                    : null;
                continue;
            }
            $filtered[] = $entry;
        }

        if (count($filtered) === count($timeline)) {
            return response()->json(['success' => false, 'message' => 'Timeline entry not found'], 404);
        }

        $this->deleteManagedTimelineImage($deletedImageUrl);

        SystemConfig::setValue('company_timeline', $filtered, 'json', 'Company journey milestones');
        CacheResponse::invalidate();

        return $this->sendResponse(null, 'Timeline entry deleted successfully');
    }

    private function storeTimelineImage(UploadedFile $file): string
    {
        $path = $file->store('timeline', 'public');
        return '/storage/' . ltrim($path, '/');
    }

    private function deleteManagedTimelineImage(?string $url): void
    {
        if (!$url || !str_starts_with($url, '/storage/timeline/')) {
            return;
        }

        $relativePath = substr($url, strlen('/storage/'));
        if ($relativePath !== '' && Storage::disk('public')->exists($relativePath)) {
            Storage::disk('public')->delete($relativePath);
        }
    }

    /* ─── Individual Team-Member CRUD ───────────────────────────── */

    /**
     * Create a single team member (admin only)
     * POST /api/v1/admin/team-members
     */
    public function createTeamMember(\Illuminate\Http\Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name'          => 'required|string|max:120',
            'position'      => 'required|string|max:120',
            'bio'           => 'required|string|max:500',
            'photo_url'     => 'nullable|string|max:255',
            'specialties'   => 'nullable|array',
            'specialties.*' => 'string|max:80',
            'order'         => 'nullable|integer',
        ]);

        $team  = SystemConfig::getValue('team_members', []);
        $maxId = collect($team)->max('id') ?? 0;
        $validated['id']          = (int)$maxId + 1;
        $validated['order']       = $validated['order'] ?? (count($team) + 1);
        $validated['photo_url']   = $validated['photo_url'] ?? '';
        $validated['specialties'] = $validated['specialties'] ?? [];
        $team[] = $validated;

        usort($team, fn ($a, $b) => ($a['order'] ?? 999) <=> ($b['order'] ?? 999));
        SystemConfig::setValue('team_members', $team, 'json', 'Team members displayed on About page');
        CacheResponse::invalidate();

        return $this->sendResponse($validated, 'Team member created successfully');
    }

    /**
     * Update a single team member by id (admin only)
     * PUT /api/v1/admin/team-members/{id}
     */
    public function updateTeamMember(\Illuminate\Http\Request $request, int|string $id): JsonResponse
    {
        $validated = $request->validate([
            'name'          => 'required|string|max:120',
            'position'      => 'required|string|max:120',
            'bio'           => 'required|string|max:500',
            'photo_url'     => 'nullable|string|max:255',
            'specialties'   => 'nullable|array',
            'specialties.*' => 'string|max:80',
            'order'         => 'nullable|integer',
        ]);

        $team  = SystemConfig::getValue('team_members', []);
        $found = false;
        foreach ($team as &$member) {
            if ((int)($member['id'] ?? 0) === (int)$id) {
                $member       = array_merge($member, $validated);
                $member['id'] = (int)$id;
                $found        = true;
                break;
            }
        }
        unset($member);

        if (!$found) {
            return response()->json(['success' => false, 'message' => 'Team member not found'], 404);
        }

        usort($team, fn ($a, $b) => ($a['order'] ?? 999) <=> ($b['order'] ?? 999));
        SystemConfig::setValue('team_members', $team, 'json', 'Team members displayed on About page');
        CacheResponse::invalidate();

        return $this->sendResponse($validated, 'Team member updated successfully');
    }

    /**
     * Delete a single team member by id (admin only)
     * DELETE /api/v1/admin/team-members/{id}
     */
    public function deleteTeamMember(int|string $id): JsonResponse
    {
        $team     = SystemConfig::getValue('team_members', []);
        $filtered = array_values(array_filter($team, fn ($m) => (int)($m['id'] ?? 0) !== (int)$id));

        if (count($filtered) === count($team)) {
            return response()->json(['success' => false, 'message' => 'Team member not found'], 404);
        }

        SystemConfig::setValue('team_members', $filtered, 'json', 'Team members displayed on About page');
        CacheResponse::invalidate();

        return $this->sendResponse(null, 'Team member deleted successfully');
    }

    /**
     * Send success response
     */
    private function sendResponse(mixed $data, string $message): JsonResponse
    {
        return response()->json([
            'success' => true,
            'data' => $data,
            'message' => $message,
        ], 200);
    }
}
