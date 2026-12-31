<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ArbiterPass extends Model
{
    public const DEFAULT_SPEND_THRESHOLD = 5000.0;

    public const DEFAULT_DISCOUNT_PERCENT = 5.0;

    public const DEFAULT_VALIDITY_MONTHS = 12;

    public const STATUS_PENDING = 'pending';

    public const STATUS_ACTIVE = 'active';

    public const STATUS_EXPIRED = 'expired';

    public const STATUS_REVOKED = 'revoked';

    public const STATUS_DECLINED = 'declined';

    protected $fillable = [
        'user_id',
        'pass_number',
        'card_number',
        'status',
        'qualification_basis',
        'qualifying_spend',
        'applied_at',
        'approved_by',
        'approved_at',
        'expires_at',
        'revoked_at',
        'birthday_drink_claimed_year',
        'birthday_drink_claimed_at',
        'birthday_drink_claimed_by',
        'birthday_drink_claim_code',
        'notes',
    ];

    protected function casts(): array
    {
        return [
            'qualifying_spend' => 'float',
            'applied_at' => 'datetime',
            'approved_at' => 'datetime',
            'expires_at' => 'datetime',
            'revoked_at' => 'datetime',
            'birthday_drink_claimed_year' => 'integer',
            'birthday_drink_claimed_at' => 'datetime',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function approvedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'approved_by');
    }

    public function birthdayDrinkClaimedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'birthday_drink_claimed_by');
    }

    public function isExpired(): bool
    {
        return $this->expires_at !== null && $this->expires_at->isPast();
    }

    public function isActive(): bool
    {
        return $this->status === self::STATUS_ACTIVE && !$this->isExpired();
    }
}
