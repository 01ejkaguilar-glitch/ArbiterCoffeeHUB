<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Carbon;

class DailyFeaturedOrigin extends Model
{
    use HasFactory;

    public const SHOP_TIMEZONE = 'Asia/Manila';

    protected $fillable = [
        'coffee_bean_id',
        'feature_date',
        'start_time',
        'end_time',
        'special_notes',
        'promotion_text',
        'is_active',
        'created_by',
    ];

    protected $casts = [
        'feature_date' => 'date',
        'is_active' => 'boolean',
    ];

    // Note: start_time and end_time are TIME fields, not DATETIME.
    // They are stored/returned as strings in 'H:i:s' format.

    /**
     * Current timestamp in the shop's operating timezone (Asia/Manila).
     */
    public static function shopNow(): Carbon
    {
        return Carbon::now(self::SHOP_TIMEZONE);
    }

    /**
     * Get the coffee bean for this featured origin.
     */
    public function coffeeBean()
    {
        return $this->belongsTo(CoffeeBean::class);
    }

    /**
     * Get the user who created this featured origin.
     */
    public function creator()
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    /**
     * Scope to get active featured origins for today (time-filtered in shop timezone).
     */
    public function scopeActiveToday($query)
    {
        $now = self::shopNow();
        $today = $now->toDateString();
        $currentTime = $now->format('H:i:s');

        return $query->whereDate('feature_date', $today)
            ->where('is_active', true)
            ->where(function ($q) use ($currentTime) {
                $q->whereNull('start_time')
                    ->orWhere('start_time', '<=', $currentTime);
            })
            ->where(function ($q) use ($currentTime) {
                $q->whereNull('end_time')
                    ->orWhere('end_time', '>=', $currentTime);
            });
    }

    /**
     * Scope to get all active featured origins scheduled for today (ignores time).
     */
    public function scopeScheduledToday($query)
    {
        return $query->whereDate('feature_date', self::shopNow()->toDateString())
            ->where('is_active', true);
    }

    /**
     * Scope to get featured origins by date.
     */
    public function scopeByDate($query, $date)
    {
        return $query->whereDate('feature_date', $date);
    }
}
