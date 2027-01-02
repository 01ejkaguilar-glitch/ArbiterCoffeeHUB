<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ArbiterPass extends Model
{
    public const DEFAULT_SPEND_THRESHOLD = 5000.0;

    public const DEFAULT_MEMBERSHIP_FEE = 300.0;

    public const DEFAULT_RENEWAL_FEE = 300.0;

    public const DEFAULT_REISSUE_FEE = 0.0;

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
        'application_payment_method',
        'application_payment_reference',
        'application_fee_amount',
        'renewal_requested_at',
        'renewal_payment_method',
        'renewal_payment_reference',
        'renewal_fee_amount',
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
        'counter_otp_hash',
        'counter_otp_expires_at',
    ];

    protected $hidden = [
        'counter_otp_hash',
    ];

    protected function casts(): array
    {
        return [
            'qualifying_spend' => 'float',
            'application_fee_amount' => 'float',
            'renewal_requested_at' => 'datetime',
            'renewal_fee_amount' => 'float',
            'applied_at' => 'datetime',
            'approved_at' => 'datetime',
            'expires_at' => 'datetime',
            'revoked_at' => 'datetime',
            'birthday_drink_claimed_year' => 'integer',
            'birthday_drink_claimed_at' => 'datetime',
            'counter_otp_expires_at' => 'datetime',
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

    public function payments(): HasMany
    {
        return $this->hasMany(ArbiterPassPayment::class);
    }

    public function perkRedemptions(): HasMany
    {
        return $this->hasMany(ArbiterPassPerkRedemption::class);
    }

    public function orders(): HasMany
    {
        return $this->hasMany(Order::class);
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
