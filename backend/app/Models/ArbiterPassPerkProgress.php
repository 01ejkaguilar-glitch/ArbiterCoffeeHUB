<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ArbiterPassPerkProgress extends Model
{
    protected $table = 'arbiter_pass_perk_progress';

    protected $fillable = [
        'arbiter_pass_id',
        'perk_id',
        'current_count',
        'completed_cycles',
        'last_incremented_by',
        'last_incremented_at',
    ];

    protected function casts(): array
    {
        return [
            'current_count' => 'integer',
            'completed_cycles' => 'integer',
            'last_incremented_at' => 'datetime',
        ];
    }

    public function arbiterPass(): BelongsTo
    {
        return $this->belongsTo(ArbiterPass::class);
    }

    public function perk(): BelongsTo
    {
        return $this->belongsTo(ArbiterPassPerk::class, 'perk_id');
    }

    public function lastIncrementedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'last_incremented_by');
    }
}
