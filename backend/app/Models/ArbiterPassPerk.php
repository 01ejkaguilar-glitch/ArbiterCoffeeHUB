<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ArbiterPassPerk extends Model
{
    public const KIND_VOUCHER = 'voucher';

    public const KIND_TIME_WINDOW = 'time_window';

    public const KIND_ORDER_PERK = 'order_perk';

    public const KIND_CHALLENGE = 'challenge';

    public const VERIFY_NONE = 'none';

    public const VERIFY_OTP_OR_ID = 'otp_or_id';

    protected $fillable = [
        'code',
        'title',
        'reward_text',
        'description',
        'perk_kind',
        'campaign_month',
        'campaign_label',
        'max_uses',
        'max_uses_per_day',
        'target_count',
        'estimated_value',
        'discount_amount',
        'is_free_item',
        'reward_product_id',
        'reward_quantity',
        'min_order_amount',
        'applicable_category_ids',
        'start_time',
        'end_time',
        'weekdays_only',
        'dine_in_takeout_only',
        'verification_mode',
        'require_proof_note',
        'is_active',
        'sort_order',
    ];

    protected function casts(): array
    {
        return [
            'max_uses' => 'integer',
            'max_uses_per_day' => 'integer',
            'target_count' => 'integer',
            'estimated_value' => 'float',
            'discount_amount' => 'float',
            'is_free_item' => 'boolean',
            'reward_product_id' => 'integer',
            'reward_quantity' => 'integer',
            'min_order_amount' => 'float',
            'applicable_category_ids' => 'array',
            'weekdays_only' => 'boolean',
            'dine_in_takeout_only' => 'boolean',
            'require_proof_note' => 'boolean',
            'is_active' => 'boolean',
            'sort_order' => 'integer',
        ];
    }

    public function redemptions(): HasMany
    {
        return $this->hasMany(ArbiterPassPerkRedemption::class, 'perk_id');
    }

    public function rewardProduct(): BelongsTo
    {
        return $this->belongsTo(Product::class, 'reward_product_id');
    }

    public function progressEntries(): HasMany
    {
        return $this->hasMany(ArbiterPassPerkProgress::class, 'perk_id');
    }
}
