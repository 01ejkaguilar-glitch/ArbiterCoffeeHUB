<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ArbiterPassPayment extends Model
{
    public const TYPE_INITIAL = 'initial';

    public const TYPE_RENEWAL = 'renewal';

    public const TYPE_REISSUE = 'reissue';

    public const TYPE_ADJUSTMENT = 'adjustment';

    public const METHOD_CASH = 'cash';

    public const METHOD_GCASH = 'gcash';

    public const METHOD_BANK_TRANSFER = 'bank_transfer';

    public const METHOD_WAIVED = 'waived';

    public const STATUS_PAID = 'paid';

    public const STATUS_VOIDED = 'voided';

    public const STATUS_REFUNDED = 'refunded';

    protected $fillable = [
        'arbiter_pass_id',
        'user_id',
        'entry_type',
        'amount',
        'payment_method',
        'reference_number',
        'status',
        'is_legacy',
        'received_by',
        'paid_at',
        'period_start',
        'period_end',
        'notes',
        'voided_at',
        'voided_by',
        'void_reason',
    ];

    protected function casts(): array
    {
        return [
            'amount' => 'float',
            'is_legacy' => 'boolean',
            'paid_at' => 'datetime',
            'period_start' => 'datetime',
            'period_end' => 'datetime',
            'voided_at' => 'datetime',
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

    public function receivedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'received_by');
    }

    public function voidedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'voided_by');
    }
}
