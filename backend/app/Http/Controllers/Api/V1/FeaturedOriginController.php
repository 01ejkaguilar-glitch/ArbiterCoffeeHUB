<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Api\BaseController;
use App\Http\Middleware\CacheResponse;
use App\Models\CoffeeBean;
use App\Models\DailyFeaturedOrigin;
use App\Models\SystemConfig;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Validator;

class FeaturedOriginController extends BaseController
{
    /**
     * Get the shop's configured operating hours for a given calendar date (Asia/Manila).
     */
    protected function getOperatingHoursForDate(string $dateString): array
    {
        $allHours = SystemConfig::getValue('operating_hours', [
            'monday' => ['open' => '00:00', 'close' => '00:00', 'is_open' => false],
            'tuesday' => ['open' => '09:00', 'close' => '21:00', 'is_open' => true],
            'wednesday' => ['open' => '09:00', 'close' => '21:00', 'is_open' => true],
            'thursday' => ['open' => '09:00', 'close' => '21:00', 'is_open' => true],
            'friday' => ['open' => '09:00', 'close' => '21:00', 'is_open' => true],
            'saturday' => ['open' => '09:00', 'close' => '21:00', 'is_open' => true],
            'sunday' => ['open' => '09:00', 'close' => '21:00', 'is_open' => true],
        ]);

        $day = strtolower(Carbon::parse($dateString, DailyFeaturedOrigin::SHOP_TIMEZONE)->format('l'));
        $dayHours = is_array($allHours) && isset($allHours[$day]) && is_array($allHours[$day])
            ? $allHours[$day]
            : ['open' => '09:00', 'close' => '21:00', 'is_open' => $day !== 'monday'];

        return [
            'day' => $day,
            'is_open' => (bool) ($dayHours['is_open'] ?? false),
            'open' => substr((string) ($dayHours['open'] ?? '09:00'), 0, 5),
            'close' => substr((string) ($dayHours['close'] ?? '21:00'), 0, 5),
        ];
    }

    /**
     * Normalize an optional H:i or H:i:s time string into H:i:s.
     */
    protected function normalizeTime(?string $time): ?string
    {
        if ($time === null) {
            return null;
        }
        $trimmed = trim($time);
        if ($trimmed === '') {
            return null;
        }
        if (preg_match('/^\d{2}:\d{2}$/', $trimmed) === 1) {
            return $trimmed . ':00';
        }
        if (preg_match('/^\d{2}:\d{2}:\d{2}$/', $trimmed) === 1) {
            return $trimmed;
        }
        return $trimmed;
    }

    /**
     * Format a DailyFeaturedOrigin entry with effective serving hours and live serving status.
     */
    protected function formatOriginForPublic(DailyFeaturedOrigin $origin, array $todayHours, Carbon $shopNow): array
    {
        $effectiveStart = substr((string) ($origin->start_time ?: ($todayHours['open'] ?? '09:00')), 0, 5);
        $effectiveEnd = substr((string) ($origin->end_time ?: ($todayHours['close'] ?? '21:00')), 0, 5);
        $nowHm = $shopNow->format('H:i');

        $isServingNow = (bool) $origin->is_active
            && (bool) ($todayHours['is_open'] ?? false)
            && $nowHm >= $effectiveStart
            && $nowHm < $effectiveEnd;

        $featureDate = $origin->feature_date instanceof \DateTimeInterface
            ? $origin->feature_date->format('Y-m-d')
            : substr((string) $origin->feature_date, 0, 10);

        return [
            'id' => $origin->id,
            'coffee_bean_id' => $origin->coffee_bean_id,
            'feature_date' => $featureDate,
            'start_time' => $origin->start_time ? substr((string) $origin->start_time, 0, 5) : null,
            'end_time' => $origin->end_time ? substr((string) $origin->end_time, 0, 5) : null,
            'effective_start_time' => $effectiveStart,
            'effective_end_time' => $effectiveEnd,
            'is_serving_now' => $isServingNow,
            'special_notes' => $origin->special_notes,
            'promotion_text' => $origin->promotion_text,
            'is_active' => (bool) $origin->is_active,
            'coffee_bean' => $origin->coffeeBean,
        ];
    }

    /**
     * Public endpoint for the Home Page: returns today's scheduled featured origins and shop hours.
     */
    public function getPublicToday()
    {
        try {
            $shopNow = DailyFeaturedOrigin::shopNow();
            $todayStr = $shopNow->toDateString();
            $todayHours = $this->getOperatingHoursForDate($todayStr);

            $origins = DailyFeaturedOrigin::with('coffeeBean')
                ->whereHas('coffeeBean')
                ->scheduledToday()
                ->orderBy('start_time')
                ->orderBy('id')
                ->get();

            return $this->sendResponse([
                'date' => $todayStr,
                'timezone' => DailyFeaturedOrigin::SHOP_TIMEZONE,
                'operating_hours' => $todayHours,
                'origins' => $origins
                    ->map(fn (DailyFeaturedOrigin $origin) => $this->formatOriginForPublic($origin, $todayHours, $shopNow))
                    ->values(),
            ], "Today's featured origins retrieved successfully");
        } catch (\Exception $e) {
            return $this->sendError("Failed to retrieve today's featured origins", 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Get today's active featured origins (time-filtered).
     */
    public function getToday()
    {
        try {
            $featuredOrigins = DailyFeaturedOrigin::with('coffeeBean')
                ->whereHas('coffeeBean')
                ->activeToday()
                ->orderBy('start_time')
                ->get();

            return $this->sendResponse($featuredOrigins, "Today's featured origins retrieved successfully");
        } catch (\Exception $e) {
            return $this->sendError("Failed to retrieve today's featured origins", 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Get all featured origins scheduled for today (ignores time).
     */
    public function getTodayScheduled()
    {
        try {
            $featuredOrigins = DailyFeaturedOrigin::with('coffeeBean')
                ->whereHas('coffeeBean')
                ->scheduledToday()
                ->orderBy('start_time')
                ->get();

            return $this->sendResponse($featuredOrigins, "Today's scheduled featured origins retrieved successfully");
        } catch (\Exception $e) {
            return $this->sendError("Failed to retrieve today's scheduled featured origins", 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Get featured origins by date.
     */
    public function getByDate(Request $request)
    {
        try {
            $validator = Validator::make($request->all(), [
                'date' => 'required|date',
            ]);

            if ($validator->fails()) {
                return $this->sendValidationError($validator->errors()->toArray());
            }

            $featuredOrigins = DailyFeaturedOrigin::with('coffeeBean')
                ->whereHas('coffeeBean')
                ->byDate($request->input('date'))
                ->orderBy('start_time')
                ->get();

            return $this->sendResponse($featuredOrigins, 'Featured origins retrieved successfully');
        } catch (\Exception $e) {
            return $this->sendError('Failed to retrieve featured origins', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Get all featured origins with pagination.
     */
    public function index(Request $request)
    {
        try {
            $query = DailyFeaturedOrigin::with(['coffeeBean', 'creator'])
                ->whereHas('coffeeBean');

            if ($request->filled('start_date')) {
                $query->whereDate('feature_date', '>=', $request->input('start_date'));
            }

            if ($request->filled('end_date')) {
                $query->whereDate('feature_date', '<=', $request->input('end_date'));
            }

            if ($request->has('is_active')) {
                $query->where('is_active', $request->boolean('is_active'));
            }

            $perPage = max(1, min((int) $request->input('per_page', 50), 100));

            $featuredOrigins = $query->orderBy('feature_date', 'asc')
                ->orderBy('start_time')
                ->paginate($perPage);

            return $this->sendResponse($featuredOrigins, 'Featured origins retrieved successfully');
        } catch (\Exception $e) {
            return $this->sendError('Failed to retrieve featured origins', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Create a new featured origin.
     */
    public function store(Request $request)
    {
        try {
            $shopToday = DailyFeaturedOrigin::shopNow()->toDateString();
            $normalizedStart = $this->normalizeTime($request->input('start_time'));
            $normalizedEnd = $this->normalizeTime($request->input('end_time'));

            $payload = $request->all();
            $payload['start_time'] = $normalizedStart;
            $payload['end_time'] = $normalizedEnd;

            $validator = Validator::make($payload, [
                'coffee_bean_id' => 'required|exists:coffee_beans,id',
                'feature_date' => ['required', 'date', "after_or_equal:{$shopToday}"],
                'start_time' => ['nullable', 'regex:/^\d{2}:\d{2}:\d{2}$/'],
                'end_time' => ['nullable', 'regex:/^\d{2}:\d{2}:\d{2}$/'],
                'special_notes' => 'nullable|string|max:1000',
                'promotion_text' => 'nullable|string|max:500',
                'is_active' => 'boolean',
            ]);

            $validator->after(function ($v) use ($normalizedStart, $normalizedEnd) {
                if ($normalizedStart !== null && $normalizedEnd !== null && $normalizedEnd <= $normalizedStart) {
                    $v->errors()->add('end_time', 'End time must be after start time.');
                }
            });

            if ($validator->fails()) {
                return $this->sendValidationError($validator->errors()->toArray());
            }

            $featureDate = Carbon::parse($request->input('feature_date'), DailyFeaturedOrigin::SHOP_TIMEZONE)->toDateString();

            // Check if this bean is already featured on this date
            $existing = DailyFeaturedOrigin::where('coffee_bean_id', $request->input('coffee_bean_id'))
                ->whereDate('feature_date', $featureDate)
                ->first();

            if ($existing) {
                return $this->sendError('This coffee bean is already scheduled for this date.', 422);
            }

            // Default serving window from operating hours when both times are omitted
            if ($normalizedStart === null && $normalizedEnd === null) {
                $dayHours = $this->getOperatingHoursForDate($featureDate);
                if ($dayHours['is_open']) {
                    $normalizedStart = $this->normalizeTime($dayHours['open']);
                    $normalizedEnd = $this->normalizeTime($dayHours['close']);
                }
            }

            $featuredOrigin = DailyFeaturedOrigin::create([
                'coffee_bean_id' => $request->input('coffee_bean_id'),
                'feature_date' => $featureDate,
                'start_time' => $normalizedStart,
                'end_time' => $normalizedEnd,
                'special_notes' => $request->input('special_notes'),
                'promotion_text' => $request->input('promotion_text'),
                'is_active' => $request->boolean('is_active', true),
                'created_by' => Auth::id(),
            ]);

            $featuredOrigin->load('coffeeBean');
            CacheResponse::invalidate();

            return $this->sendCreated($featuredOrigin, 'Featured origin created successfully');
        } catch (\Exception $e) {
            return $this->sendError('Failed to create featured origin', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Get a specific featured origin.
     */
    public function show($id)
    {
        try {
            $featuredOrigin = DailyFeaturedOrigin::with(['coffeeBean', 'creator'])->find($id);

            if (!$featuredOrigin) {
                return $this->sendNotFound('Featured origin not found');
            }

            return $this->sendResponse($featuredOrigin, 'Featured origin retrieved successfully');
        } catch (\Exception $e) {
            return $this->sendError('Failed to retrieve featured origin', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Update a featured origin.
     */
    public function update(Request $request, $id)
    {
        try {
            $featuredOrigin = DailyFeaturedOrigin::find($id);

            if (!$featuredOrigin) {
                return $this->sendNotFound('Featured origin not found');
            }

            $shopToday = DailyFeaturedOrigin::shopNow()->toDateString();
            $hasStart = $request->has('start_time');
            $hasEnd = $request->has('end_time');
            $normalizedStart = $hasStart ? $this->normalizeTime($request->input('start_time')) : $featuredOrigin->start_time;
            $normalizedEnd = $hasEnd ? $this->normalizeTime($request->input('end_time')) : $featuredOrigin->end_time;

            $payload = $request->all();
            if ($hasStart) {
                $payload['start_time'] = $normalizedStart;
            }
            if ($hasEnd) {
                $payload['end_time'] = $normalizedEnd;
            }

            $validator = Validator::make($payload, [
                'coffee_bean_id' => 'sometimes|exists:coffee_beans,id',
                'feature_date' => ['sometimes', 'date', "after_or_equal:{$shopToday}"],
                'start_time' => ['nullable', 'regex:/^\d{2}:\d{2}:\d{2}$/'],
                'end_time' => ['nullable', 'regex:/^\d{2}:\d{2}:\d{2}$/'],
                'special_notes' => 'nullable|string|max:1000',
                'promotion_text' => 'nullable|string|max:500',
                'is_active' => 'boolean',
            ]);

            $validator->after(function ($v) use ($normalizedStart, $normalizedEnd) {
                if ($normalizedStart !== null && $normalizedEnd !== null && $normalizedEnd <= $normalizedStart) {
                    $v->errors()->add('end_time', 'End time must be after start time.');
                }
            });

            if ($validator->fails()) {
                return $this->sendValidationError($validator->errors()->toArray());
            }

            $beanId = $request->input('coffee_bean_id', $featuredOrigin->coffee_bean_id);
            $rawDate = $request->input('feature_date', $featuredOrigin->feature_date);
            $date = Carbon::parse($rawDate, DailyFeaturedOrigin::SHOP_TIMEZONE)->toDateString();

            if ($request->has('coffee_bean_id') || $request->has('feature_date')) {
                $existing = DailyFeaturedOrigin::where('coffee_bean_id', $beanId)
                    ->whereDate('feature_date', $date)
                    ->where('id', '!=', $id)
                    ->first();

                if ($existing) {
                    return $this->sendError('This coffee bean is already scheduled for this date.', 422);
                }
            }

            $updates = $request->only([
                'coffee_bean_id',
                'special_notes',
                'promotion_text',
                'is_active',
            ]);

            if ($request->has('feature_date')) {
                $updates['feature_date'] = $date;
            }
            if ($hasStart) {
                $updates['start_time'] = $normalizedStart;
            }
            if ($hasEnd) {
                $updates['end_time'] = $normalizedEnd;
            }

            $featuredOrigin->update($updates);
            $featuredOrigin->load('coffeeBean');
            CacheResponse::invalidate();

            return $this->sendResponse($featuredOrigin, 'Featured origin updated successfully');
        } catch (\Exception $e) {
            return $this->sendError('Failed to update featured origin', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Delete a featured origin.
     */
    public function destroy($id)
    {
        try {
            $featuredOrigin = DailyFeaturedOrigin::find($id);

            if (!$featuredOrigin) {
                return $this->sendNotFound('Featured origin not found');
            }

            $featuredOrigin->delete();
            CacheResponse::invalidate();

            return $this->sendResponse(null, 'Featured origin deleted successfully');
        } catch (\Exception $e) {
            return $this->sendError('Failed to delete featured origin', 500, ['error' => $e->getMessage()]);
        }
    }

    /**
     * Get all available coffee beans that can be scheduled for daily origin.
     */
    public function getAvailableBeans()
    {
        try {
            $beans = CoffeeBean::orderBy('name')
                ->get(['id', 'name', 'origin_country', 'region', 'image_url', 'is_featured']);

            return $this->sendResponse($beans, 'Available coffee beans retrieved successfully');
        } catch (\Exception $e) {
            return $this->sendError('Failed to retrieve available beans', 500, ['error' => $e->getMessage()]);
        }
    }
}
