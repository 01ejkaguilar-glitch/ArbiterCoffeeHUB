<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ArbiterPassPerkRedemption extends Model
{
    public const TYPE_BIRTHDAY_DRINK = 'birthday_drink';

    public const TYPE_CUSTOM = 'custom_perk';

    protected $fillable = [
        'arbiter_pass_id',
        'user_id',
        'perk_id',
        'perk_type',
        'title',
        'claim_code',
        'estimated_value',
        'order_id',
        'redeemed_by',
        'redeemed_at',
        'notes',
    ];

    protected function casts(): array
    {
        return [
            'estimated_value' => 'float',
            'redeemed_at' => 'datetime',
        ];
    }

    public function arbiterPass(): BelongsTo
    {
        return $this->belongsTo(ArbiterPass::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function perk(): BelongsTo
    {
        return $this->belongsTo(ArbiterPassPerk::class, 'perk_id');
    }

    public function order(): BelongsTo
    {
        return $this->belongsTo(Order::class);
    }

    public function redeemedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'redeemed_by');
    }
}
