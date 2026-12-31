<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * @property int $id
 * @property string $title
 * @property string $content
 * @property string $category
 * @property string|null $featured_image
 * @property bool $is_published
 * @property bool $is_pinned
 * @property \Illuminate\Support\Carbon|null $published_at
 * @property \Illuminate\Support\Carbon|null $expires_at
 * @property int|null $created_by
 * @property \Illuminate\Support\Carbon|null $created_at
 * @property \Illuminate\Support\Carbon|null $updated_at
 * @property \Illuminate\Support\Carbon|null $deleted_at
 * @property-read \App\Models\User|null $creator
 * @method static Builder<static>|Announcement newModelQuery()
 * @method static Builder<static>|Announcement newQuery()
 * @method static Builder<static>|Announcement onlyTrashed()
 * @method static Builder<static>|Announcement published()
 * @method static Builder<static>|Announcement active()
 * @method static Builder<static>|Announcement orderedForFeed()
 * @method static Builder<static>|Announcement query()
 * @method static Builder<static>|Announcement whereCategory($value)
 * @method static Builder<static>|Announcement whereContent($value)
 * @method static Builder<static>|Announcement whereCreatedAt($value)
 * @method static Builder<static>|Announcement whereCreatedBy($value)
 * @method static Builder<static>|Announcement whereDeletedAt($value)
 * @method static Builder<static>|Announcement whereFeaturedImage($value)
 * @method static Builder<static>|Announcement whereId($value)
 * @method static Builder<static>|Announcement whereIsPublished($value)
 * @method static Builder<static>|Announcement wherePublishedAt($value)
 * @method static Builder<static>|Announcement whereTitle($value)
 * @method static Builder<static>|Announcement whereUpdatedAt($value)
 * @method static Builder<static>|Announcement withTrashed(bool $withTrashed = true)
 * @method static Builder<static>|Announcement withoutTrashed()
 */
class Announcement extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'title',
        'content',
        'category',
        'audience',
        'featured_image',
        'images',
        'layout',
        'is_published',
        'is_pinned',
        'published_at',
        'expires_at',
        'created_by',
    ];

    protected $attributes = [
        'layout' => 'classic',
        'audience' => 'public',
        'is_pinned' => false,
    ];

    protected $casts = [
        'images' => 'array',
        'is_published' => 'boolean',
        'is_pinned' => 'boolean',
        'published_at' => 'datetime',
        'expires_at' => 'datetime',
    ];

    /**
     * Get the creator of the announcement.
     */
    public function creator()
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    /**
     * Scope to get published announcements.
     */
    public function scopePublished(Builder $query): Builder
    {
        return $query->where('is_published', true);
    }

    /**
     * Scope to get published announcements that have not expired.
     */
    public function scopeActive(Builder $query): Builder
    {
        return $query->published()
            ->where(function (Builder $q): void {
                $q->whereNull('expires_at')->orWhere('expires_at', '>', now());
            });
    }

    /**
     * Scope to order announcements for public/VIP feeds (pinned first, then newest).
     */
    public function scopeOrderedForFeed(Builder $query): Builder
    {
        return $query
            ->orderByDesc('is_pinned')
            ->orderByDesc('published_at')
            ->orderByDesc('created_at');
    }
}
