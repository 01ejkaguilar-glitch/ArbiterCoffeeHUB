<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ArbiterPassPerk extends Model
{
    public const KIND_VOUCHER = 'voucher';

    public const KIND_TIME_WINDOW = 'time_window';

    public const KIND_ORDER_PERK = 'order_perk';

    public const KIND_CHALLENGE = 'challenge';

    protected $fillable = [
        'code',
        'title',
        'reward_text',
        'description',
        'perk_kind',
        'campaign_month',
        'campaign_label',
        'max_uses',
        'target_count',
        'estimated_value',
        'start_time',
        'end_time',
        'weekdays_only',
        'dine_in_takeout_only',
        'is_active',
        'sort_order',
    ];

    protected function casts(): array
    {
        return [
            'max_uses' => 'integer',
            'target_count' => 'integer',
            'estimated_value' => 'float',
            'weekdays_only' => 'boolean',
            'dine_in_takeout_only' => 'boolean',
            'is_active' => 'boolean',
            'sort_order' => 'integer',
        ];
    }

    public function redemptions(): HasMany
    {
        return $this->hasMany(ArbiterPassPerkRedemption::class, 'perk_id');
    }

    public function progressEntries(): HasMany
    {
        return $this->hasMany(ArbiterPassPerkProgress::class, 'perk_id');
    }
}
