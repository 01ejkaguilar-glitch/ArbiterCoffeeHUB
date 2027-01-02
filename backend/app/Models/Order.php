<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * @property int $id
 * @property int|null $user_id
 * @property int|null $arbiter_pass_id
 * @property string|null $arbiter_pass_number
 * @property string $order_number
 * @property string $status
 * @property string $order_type
 * @property float|null $subtotal
 * @property string|null $discount_type
 * @property float|null $discount_amount
 * @property float|null $delivery_fee
 * @property float|null $total_amount
 * @property-read bool $is_vip_order
 * @property string $payment_method
 * @property string $payment_status
 * @property string|null $delivery_address
 * @property string|null $special_instructions
 * @property \Illuminate\Support\Carbon|null $prepared_at
 * @property \Illuminate\Support\Carbon|null $completed_at
 * @property \Illuminate\Support\Carbon $created_at
 * @property \Illuminate\Support\Carbon $updated_at
 * @property \Illuminate\Support\Carbon|null $deleted_at
 * @property-read \Illuminate\Database\Eloquent\Collection<int, \App\Models\OrderItem> $orderItems
 * @property-read int|null $order_items_count
 * @property-read \App\Models\User|null $user
 * @method static \Database\Factories\OrderFactory factory($count = null, $state = [])
 * @method static \Illuminate\Database\Eloquent\Builder<static>|Order newModelQuery()
 * @method static \Illuminate\Database\Eloquent\Builder<static>|Order newQuery()
 * @method static \Illuminate\Database\Eloquent\Builder<static>|Order onlyTrashed()
 * @method static \Illuminate\Database\Eloquent\Builder<static>|Order pending()
 * @method static \Illuminate\Database\Eloquent\Builder<static>|Order preparing()
 * @method static \Illuminate\Database\Eloquent\Builder<static>|Order query()
 * @method static \Illuminate\Database\Eloquent\Builder<static>|Order whereCompletedAt($value)
 * @method static \Illuminate\Database\Eloquent\Builder<static>|Order whereCreatedAt($value)
 * @method static \Illuminate\Database\Eloquent\Builder<static>|Order whereDeletedAt($value)
 * @method static \Illuminate\Database\Eloquent\Builder<static>|Order whereDeliveryAddress($value)
 * @method static \Illuminate\Database\Eloquent\Builder<static>|Order whereDeliveryFee($value)
 * @method static \Illuminate\Database\Eloquent\Builder<static>|Order whereId($value)
 * @method static \Illuminate\Database\Eloquent\Builder<static>|Order whereOrderNumber($value)
 * @method static \Illuminate\Database\Eloquent\Builder<static>|Order whereOrderType($value)
 * @method static \Illuminate\Database\Eloquent\Builder<static>|Order wherePaymentMethod($value)
 * @method static \Illuminate\Database\Eloquent\Builder<static>|Order wherePaymentStatus($value)
 * @method static \Illuminate\Database\Eloquent\Builder<static>|Order wherePreparedAt($value)
 * @method static \Illuminate\Database\Eloquent\Builder<static>|Order whereSpecialInstructions($value)
 * @method static \Illuminate\Database\Eloquent\Builder<static>|Order whereStatus($value)
 * @method static \Illuminate\Database\Eloquent\Builder<static>|Order whereSubtotal($value)
 * @method static \Illuminate\Database\Eloquent\Builder<static>|Order whereTotalAmount($value)
 * @method static \Illuminate\Database\Eloquent\Builder<static>|Order whereUpdatedAt($value)
 * @method static \Illuminate\Database\Eloquent\Builder<static>|Order whereUserId($value)
 * @method static \Illuminate\Database\Eloquent\Builder<static>|Order withTrashed(bool $withTrashed = true)
 * @method static \Illuminate\Database\Eloquent\Builder<static>|Order withoutTrashed()
 */
class Order extends Model
{
    use HasFactory, SoftDeletes;

    protected $fillable = [
        'user_id',
        'arbiter_pass_id',
        'arbiter_pass_number',
        'barista_id',
        'order_number',
        'status',
        'order_type',
        'subtotal',
        'discount_type',
        'discount_amount',
        'perk_discount_amount',
        'delivery_fee',
        'total_amount',
        'payment_method',
        'payment_status',
        'delivery_address_id',
        'delivery_address',
        'scheduled_time',
        'notes',
        // 'coupon_code',
        'special_instructions',
        'prepared_at',
        'completed_at',
    ];

    protected $casts = [
        'subtotal' => 'decimal:2',
        'discount_amount' => 'decimal:2',
        'perk_discount_amount' => 'decimal:2',
        'delivery_fee' => 'decimal:2',
        'total_amount' => 'decimal:2',
        'scheduled_time' => 'datetime',
        'prepared_at' => 'datetime',
        'completed_at' => 'datetime',
    ];

    /**
     * @var list<string>
     */
    protected $appends = [
        'is_vip_order',
    ];

    /**
     * Generate unique order number.
     */
    // protected static function boot()
    // {
    //     parent::boot();

    //     static::creating(function ($order) {
    //         if (!$order->order_number) {
    //             $order->order_number = 'ORD-' . date('Ymd') . '-' . strtoupper(substr(uniqid(), -6));
    //         }
    //     });
    // }

    protected static function booted(): void
    {
        static::saved(function (Order $order): void {
            try {
                $loyalty = app(\App\Services\LoyaltyCardService::class);
                if ($order->status === 'cancelled') {
                    $loyalty->revokeStampForOrder($order);
                } elseif ($order->user_id !== null && ($order->payment_status === 'paid' || $order->status === 'completed')) {
                    $loyalty->awardStampForOrder($order);

                    $customer = User::find($order->user_id);
                    if ($customer) {
                        $reminders = app(\App\Services\ReminderService::class);
                        $reminders->checkAndNotifyVipQualification($customer);
                        $reminders->checkAndNotifyProfileBirthdayNudge($customer);
                    }
                }
            } catch (\Throwable $e) {
                \Illuminate\Support\Facades\Log::warning('Loyalty stamp sync failed for order.', [
                    'order_id' => $order->id,
                    'error' => $e->getMessage(),
                ]);
            }
        });
    }

    /**
     * Get the user that owns the order.
     */
    public function user()
    {
        return $this->belongsTo(User::class);
    }

    /**
     * Get the Arbiter Pass VIP snapshot linked to this order (if any).
     */
    public function arbiterPass()
    {
        return $this->belongsTo(ArbiterPass::class);
    }

    /**
     * True when the order was placed by/linked to an active Arbiter Pass VIP.
     */
    public function getIsVipOrderAttribute(): bool
    {
        return $this->arbiter_pass_id !== null
            || !empty($this->arbiter_pass_number)
            || $this->discount_type === 'arbiter_pass';
    }

    /**
     * Get the barista assigned to the order.
     */
    public function barista()
    {
        return $this->belongsTo(User::class, 'barista_id');
    }

    /**
     * Get the order items for the order.
     */
    public function orderItems()
    {
        return $this->hasMany(OrderItem::class);
    }

    /**
     * Backwards-compatible alias for `orderItems()` used in older tests.
     */
    public function items()
    {
        return $this->orderItems();
    }

    /**
     * Get the delivery address for the order.
     */
    public function deliveryAddress()
    {
        return $this->belongsTo(Address::class, 'delivery_address_id');
    }

    /**
     * Scope to get pending orders.
     */
    public function scopePending(\Illuminate\Database\Eloquent\Builder $query)
    {
        return $query->where('status', 'pending');
    }

    /**
     * Scope to get preparing orders.
     */
    public function scopePreparing(\Illuminate\Database\Eloquent\Builder $query)
    {
        return $query->where('status', 'preparing');
    }

    /**
     * Scope to orders representing real settled revenue:
     * excludes parked HOLD-% drafts, cancelled orders, and refunded/failed/reversed payments;
     * includes paid orders as well as completed orders whose payment_status was left pending/null.
     */
    public function scopeSettledSales(\Illuminate\Database\Eloquent\Builder $query)
    {
        return self::applySettledSalesFilter($query, $this->getTable());
    }

    /**
     * Apply the settled-sales predicate to either an Eloquent or Query Builder instance.
     *
     * @param \Illuminate\Database\Eloquent\Builder|\Illuminate\Database\Query\Builder $query
     * @return \Illuminate\Database\Eloquent\Builder|\Illuminate\Database\Query\Builder
     */
    public static function applySettledSalesFilter($query, string $table = 'orders')
    {
        $prefix = $table !== '' ? "{$table}." : '';

        return $query
            ->where("{$prefix}order_number", 'not like', 'HOLD-%')
            ->where("{$prefix}status", '!=', 'cancelled')
            ->where(function ($q) use ($prefix) {
                $q->where("{$prefix}payment_status", 'paid')
                    ->orWhere(function ($cq) use ($prefix) {
                        $cq->where("{$prefix}status", 'completed')
                            ->where(function ($pq) use ($prefix) {
                                $pq->whereNull("{$prefix}payment_status")
                                    ->orWhereNotIn("{$prefix}payment_status", ['refunded', 'failed', 'reversed']);
                            });
                    });
            });
    }

    /**
     * Raw SQL expression for settled-sales filtering inside conditional SUM/CASE queries.
     */
    public static function settledSalesSql(string $table = ''): string
    {
        $p = $table !== '' ? "{$table}." : '';

        return "{$p}order_number NOT LIKE 'HOLD-%' "
            . "AND {$p}status != 'cancelled' "
            . "AND ({$p}payment_status = 'paid' OR ({$p}status = 'completed' AND ({$p}payment_status IS NULL OR {$p}payment_status NOT IN ('refunded', 'failed', 'reversed'))))";
    }
}
