<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class LoyaltyCard extends Model
{
    public const MIN_ORDER_AMOUNT = 600.0;
    public const MAX_STAMPS = 10;
    public const STARTER_MILESTONE = 5;
    public const COFFEE_MILESTONE = 10;
    public const VALIDITY_MONTHS = 6;
    public const ELIGIBLE_ORDER_TYPES = ['dine-in', 'take-out'];

    protected $fillable = [
        'user_id',
        'card_number',
        'status',
        'stamps_count',
        'issued_at',
        'expires_at',
        'starter_claimed_at',
        'starter_claimed_by',
        'starter_claim_code',
        'coffee_claimed_at',
        'coffee_claimed_by',
        'coffee_claim_code',
        'completed_at',
    ];

    protected function casts(): array
    {
        return [
            'stamps_count' => 'integer',
            'issued_at' => 'datetime',
            'expires_at' => 'datetime',
            'starter_claimed_at' => 'datetime',
            'coffee_claimed_at' => 'datetime',
            'completed_at' => 'datetime',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function stamps(): HasMany
    {
        return $this->hasMany(LoyaltyStamp::class)->orderBy('stamp_number');
    }

    public function starterClaimedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'starter_claimed_by');
    }

    public function coffeeClaimedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'coffee_claimed_by');
    }

    public function isExpired(): bool
    {
        return $this->expires_at !== null && $this->expires_at->isPast();
    }

    public function isStarterUnlocked(): bool
    {
        return $this->stamps_count >= self::STARTER_MILESTONE;
    }

    public function isCoffeeUnlocked(): bool
    {
        return $this->stamps_count >= self::COFFEE_MILESTONE;
    }

    public function hasUnclaimedRewards(): bool
    {
        if ($this->isExpired()) {
            return false;
        }

        return ($this->isStarterUnlocked() && $this->starter_claimed_at === null)
            || ($this->isCoffeeUnlocked() && $this->coffee_claimed_at === null);
    }
}
