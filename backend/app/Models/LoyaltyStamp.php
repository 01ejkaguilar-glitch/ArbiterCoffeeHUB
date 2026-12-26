<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class LoyaltyStamp extends Model
{
    protected $fillable = [
        'loyalty_card_id',
        'order_id',
        'stamped_by',
        'stamp_number',
        'order_amount',
        'source',
        'notes',
        'stamped_at',
    ];

    protected function casts(): array
    {
        return [
            'stamp_number' => 'integer',
            'order_amount' => 'decimal:2',
            'stamped_at' => 'datetime',
        ];
    }

    public function loyaltyCard(): BelongsTo
    {
        return $this->belongsTo(LoyaltyCard::class);
    }

    public function order(): BelongsTo
    {
        return $this->belongsTo(Order::class);
    }

    public function stampedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'stamped_by');
    }
}
