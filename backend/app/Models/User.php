<?php

namespace App\Models;

// use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\SoftDeletes;
use Laravel\Sanctum\HasApiTokens;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Hash;
use Spatie\Permission\Traits\HasRoles;
use App\Notifications\ResetPasswordNotification;

/**
 * @property int $id
 * @property string $name
 * @property string $email
 * @property string $password
 * @property string|null $remember_token
 * @property \Illuminate\Support\Carbon|null $email_verified_at
 * @property \Illuminate\Support\Carbon $created_at
 * @property \Illuminate\Support\Carbon $updated_at
 * @property-read \Illuminate\Database\Eloquent\Collection<int, \App\Models\Announcement> $announcements
 * @property-read int|null $announcements_count
 * @property-read \App\Models\CustomerProfile|null $customerProfile
 * @property-read \Illuminate\Notifications\DatabaseNotificationCollection<int, \Illuminate\Notifications\DatabaseNotification> $notifications
 * @property-read int|null $notifications_count
 * @property-read \Illuminate\Database\Eloquent\Collection<int, \App\Models\Order> $orders
 * @property-read int|null $orders_count
 * @property-read \Illuminate\Database\Eloquent\Collection<int, \Spatie\Permission\Models\Permission> $permissions
 * @property-read int|null $permissions_count
 * @property-read \Illuminate\Database\Eloquent\Collection<int, \Spatie\Permission\Models\Role> $roles
 * @property-read int|null $roles_count
 * @property-read \App\Models\TasteProfile|null $tasteProfile
 * @property-read \Illuminate\Database\Eloquent\Collection<int, \Laravel\Sanctum\PersonalAccessToken> $tokens
 * @property-read int|null $tokens_count
 * @method static \Database\Factories\UserFactory factory($count = null, $state = [])
 * @method static \Illuminate\Database\Eloquent\Builder<static>|User newModelQuery()
 * @method static \Illuminate\Database\Eloquent\Builder<static>|User newQuery()
 * @method static \Illuminate\Database\Eloquent\Builder<static>|User permission($permissions, $without = false)
 * @method static \Illuminate\Database\Eloquent\Builder<static>|User query()
 * @method static \Illuminate\Database\Eloquent\Builder<static>|User role($roles, $guard = null, $without = false)
 * @method static \Illuminate\Database\Eloquent\Builder<static>|User whereCreatedAt($value)
 * @method static \Illuminate\Database\Eloquent\Builder<static>|User whereEmail($value)
 * @method static \Illuminate\Database\Eloquent\Builder<static>|User whereEmailVerifiedAt($value)
 * @method static \Illuminate\Database\Eloquent\Builder<static>|User whereId($value)
 * @method static \Illuminate\Database\Eloquent\Builder<static>|User whereName($value)
 * @method static \Illuminate\Database\Eloquent\Builder<static>|User wherePassword($value)
 * @method static \Illuminate\Database\Eloquent\Builder<static>|User whereRememberToken($value)
 * @method static \Illuminate\Database\Eloquent\Builder<static>|User whereUpdatedAt($value)
 * @method static \Illuminate\Database\Eloquent\Builder<static>|User withoutPermission($permissions)
 * @method static \Illuminate\Database\Eloquent\Builder<static>|User withoutRole($roles, $guard = null)
 */
class User extends Authenticatable
{
    /** @use HasFactory<\Database\Factories\UserFactory> */
    use HasFactory, Notifiable, HasApiTokens, HasRoles, SoftDeletes;

    /**
     * Always resolve Spatie roles/permissions against the 'web' guard so
     * role assignments inside auth:sanctum routes match RoleSeeder.
     */
    protected string $guard_name = 'web';

    /**
     * The attributes that are mass assignable.
     *
     * @var list<string>
     */
    protected $fillable = [
        'name',
        'email',
        'google_id',
        'google_email',
        'facebook_id',
        'facebook_email',
        'facebook_name',
        'password',
        'has_password',
        'failed_login_attempts',
        'locked_until',
        'password_history',
        'two_factor_secret',
        'two_factor_enabled',
        'two_factor_confirmed_at',
        'recovery_codes',
        'recovery_codes_updated_at'
    ];

    /**
     * The attributes that should be hidden for serialization.
     *
     * @var list<string>
     */
    protected $hidden = [
        'password',
        'remember_token',
        'two_factor_secret',
        'recovery_codes',
        'password_history',
    ];

    /**
     * Computed attributes appended when backing relations are eager-loaded.
     *
     * @var list<string>
     */
    protected $appends = [
        'vip',
    ];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'has_password' => 'boolean',
            'password_history' => 'array',
            'failed_login_attempts' => 'integer',
            'locked_until' => 'datetime',
            'two_factor_enabled' => 'boolean',
            'two_factor_confirmed_at' => 'datetime',
            'recovery_codes' => 'array',
            'recovery_codes_updated_at' => 'datetime'
        ];
    }

    public function hasPassword(): bool
    {
        return (bool) ($this->has_password ?? true);
    }

    /**
     * Transparently encrypt two-factor secrets at rest while remaining compatible
     * with legacy plaintext values stored before encryption was enabled.
     */
    protected function twoFactorSecret(): Attribute
    {
        return Attribute::make(
            get: static function (?string $value): ?string {
                if ($value === null || $value === '') {
                    return $value;
                }
                try {
                    return Crypt::decryptString($value);
                } catch (DecryptException) {
                    // Backward compatibility for legacy plaintext secrets already in DB
                    return $value;
                }
            },
            set: static function (?string $value): ?string {
                if ($value === null || $value === '') {
                    return $value;
                }
                try {
                    Crypt::decryptString($value);
                    return $value;
                } catch (DecryptException) {
                    return Crypt::encryptString($value);
                }
            },
        );
    }

    /**
     * Get the customer profile for the user.
     */
    public function customerProfile()
    {
        return $this->hasOne(CustomerProfile::class);
    }

    /**
     * Get the orders for the user.
     */
    public function orders()
    {
        return $this->hasMany(Order::class);
    }

    /**
     * Get the announcements created by the user.
     */
    public function announcements()
    {
        return $this->hasMany(Announcement::class, 'created_by');
    }

    /**
     * Get the taste profile for the user.
     */
    public function tasteProfile()
    {
        return $this->hasOne(TasteProfile::class, 'customer_id');
    }

    /**
     * Get the loyalty cards for the user.
     */
    public function loyaltyCards()
    {
        return $this->hasMany(LoyaltyCard::class);
    }

    /**
     * Get the Arbiter Pass VIP membership for the user.
     */
    public function arbiterPass()
    {
        return $this->hasOne(ArbiterPass::class);
    }

    /**
     * Lightweight VIP status computed strictly from already-loaded relations (zero N+1 queries).
     *
     * @return array{
     *   is_active: bool,
     *   pass_number: string,
     *   expires_at: string|null,
     *   birth_month_eligible: bool,
     *   birth_month_claimed: bool
     * }|null
     */
    public function getVipAttribute(): ?array
    {
        if (!$this->relationLoaded('arbiterPass')) {
            return null;
        }

        /** @var ArbiterPass|null $pass */
        $pass = $this->getRelation('arbiterPass');
        if (!$pass || !$pass->isActive()) {
            return null;
        }

        $manilaNow = now('Asia/Manila');
        $currentYear = (int) $manilaNow->year;
        $claimedThisYear = (int) $pass->birthday_drink_claimed_year === $currentYear;
        $birthMonthEligible = false;

        if ($this->relationLoaded('customerProfile')) {
            $birthday = $this->getRelation('customerProfile')?->birthday;
            $birthMonthEligible = $birthday !== null
                && (int) $birthday->month === (int) $manilaNow->month
                && !$claimedThisYear;
        }

        return [
            'is_active' => true,
            'pass_number' => $pass->pass_number,
            'expires_at' => $pass->expires_at?->toIso8601String(),
            'birth_month_eligible' => $birthMonthEligible,
            'birth_month_claimed' => $claimedThisYear,
        ];
    }

    /**
     * Get the web push subscriptions for the user.
     */
    public function pushSubscriptions()
    {
        return $this->hasMany(PushSubscription::class);
    }

    /**
     * Get the native mobile device push tokens (FCM) for the user.
     */
    public function deviceTokens()
    {
        return $this->hasMany(DeviceToken::class);
    }

    /**
     * Get the employee profile for the user.
     */
    public function employee()
    {
        return $this->hasOne(Employee::class);
    }

    /**
     * Route broadcast notifications to the user-notifications channel.
     */
    public function receivesBroadcastNotificationsOn(): string
    {
        return 'user-notifications-' . $this->id;
    }

    /**
     * Send the password reset notification.
     *
     * @param  string  $token
     * @return void
     */
    public function sendPasswordResetNotification($token)
    {
        $this->notify(new ResetPasswordNotification($token));
    }

    /**
     * Check if the account is locked due to too many failed login attempts.
     *
     * @return bool
     */
    public function isLocked(): bool
    {
        return $this->locked_until && $this->locked_until->isFuture();
    }

    /**
     * Increment failed login attempts and lock account if threshold is reached.
     *
     * @return void
     */
    public function incrementFailedLoginAttempts(): void
    {
        $this->increment('failed_login_attempts');

        // Lock account after 5 failed attempts for 30 minutes
        if ($this->failed_login_attempts >= 5) {
            $this->locked_until = now()->addMinutes(30);
            $this->save();
        }
    }

    /**
     * Reset failed login attempts and unlock account.
     *
     * @return void
     */
    public function resetFailedLoginAttempts(): void
    {
        $this->failed_login_attempts = 0;
        $this->locked_until = null;
        $this->save();
    }

    /**
     * Add a password hash to the password history.
     *
     * @param  string  $hashedPassword
     * @return void
     */
    public function addPasswordToHistory(string $hashedPassword): void
    {
        $history = $this->password_history ?: [];

        // Keep last 5 passwords
        $history[] = $hashedPassword;
        if (count($history) > 5) {
            array_shift($history);
        }

        $this->password_history = $history;
        $this->save();
    }

    /**
     * Check if a plain-text password matches any hash in the password history.
     *
     * @param  string  $plainPassword
     * @return bool
     */
    public function passwordIsInHistory(string $plainPassword): bool
    {
        $history = $this->password_history ?: [];
        foreach ($history as $oldHash) {
            if (is_string($oldHash) && Hash::check($plainPassword, $oldHash)) {
                return true;
            }
        }
        return false;
    }

    /**
     * Generate a new RFC 4648 Base32 TOTP secret for two-factor authentication.
     *
     * @return string
     */
    public function generateTwoFaSecret(): string
    {
        $alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
        $bytes = random_bytes(20);
        $bits = '';
        foreach (str_split($bytes) as $byte) {
            $bits .= str_pad(decbin(ord($byte)), 8, '0', STR_PAD_LEFT);
        }

        $secret = '';
        foreach (str_split($bits, 5) as $chunk) {
            if (strlen($chunk) < 5) {
                $chunk = str_pad($chunk, 5, '0', STR_PAD_RIGHT);
            }
            $secret .= $alphabet[bindec($chunk)];
        }

        return $secret;
    }

    /**
     * Enable two-factor authentication for the user.
     *
     * @param  string  $secret
     * @return void
     */
    public function enableTwoFactorAuthentication(string $secret): void
    {
        $this->two_factor_secret = $secret;
        $this->two_factor_enabled = true;
        $this->save();
    }

    /**
     * Disable two-factor authentication for the user.
     *
     * @return void
     */
    public function disableTwoFactorAuthentication(): void
    {
        $this->two_factor_secret = null;
        $this->two_factor_enabled = false;
        $this->two_factor_confirmed_at = null;
        $this->recovery_codes = null;
        $this->recovery_codes_updated_at = null;
        $this->save();
    }

    /**
     * Verify a 6-digit RFC 6238 TOTP code against the user's Base32 secret (±1 time step tolerance).
     *
     * @param  string  $code
     * @return bool
     */
    public function verifyTwoFaCode(string $code): bool
    {
        if (!$this->two_factor_enabled || !$this->two_factor_secret) {
            return false;
        }

        $normalizedCode = trim($code);
        if (!preg_match('/^\d{6}$/', $normalizedCode)) {
            return false;
        }

        $secretKey = $this->base32Decode($this->two_factor_secret);
        if ($secretKey === '') {
            return false;
        }

        $timeSlice = (int) floor(time() / 30);
        for ($offset = -1; $offset <= 1; $offset++) {
            $calculated = $this->computeTotp($secretKey, $timeSlice + $offset);
            if (hash_equals($calculated, $normalizedCode)) {
                return true;
            }
        }

        return false;
    }

    /**
     * Decode an RFC 4648 Base32 string into raw binary bytes.
     */
    private function base32Decode(string $secret): string
    {
        $alphabet = array_flip(str_split('ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'));
        $clean = strtoupper(preg_replace('/[^A-Z2-7]/', '', $secret) ?? '');
        if ($clean === '') {
            return '';
        }

        $bits = '';
        foreach (str_split($clean) as $char) {
            if (!isset($alphabet[$char])) {
                return '';
            }
            $bits .= str_pad(decbin($alphabet[$char]), 5, '0', STR_PAD_LEFT);
        }

        $binary = '';
        foreach (str_split($bits, 8) as $byteBits) {
            if (strlen($byteBits) === 8) {
                $binary .= chr(bindec($byteBits));
            }
        }

        return $binary;
    }

    /**
     * Compute a 6-digit RFC 6238 TOTP value for a given counter slice.
     */
    private function computeTotp(string $secretKey, int $timeSlice): string
    {
        $time = pack('N*', 0) . pack('N*', $timeSlice);
        $hm = hash_hmac('sha1', $time, $secretKey, true);
        $offset = ord(substr($hm, -1)) & 0x0F;
        $hashPart = substr($hm, $offset, 4);
        $value = unpack('N', $hashPart)[1] & 0x7FFFFFFF;

        return str_pad((string) ($value % 1000000), 6, '0', STR_PAD_LEFT);
    }

    /**
     * Generate recovery codes for two-factor authentication backup.
     *
     * @return array
     */
    public function generateRecoveryCodes(): array
    {
        // Generate 10 recovery codes, each 8 characters long
        $codes = [];
        for ($i = 0; $i < 10; $i++) {
            $codes[] = strtoupper(bin2hex(random_bytes(4)));
        }

        // Store the hashed versions for security
        $hashedCodes = array_map(function ($code) {
            return hash('sha256', $code);
        }, $codes);

        $this->recovery_codes = $hashedCodes;
        $this->recovery_codes_updated_at = now();
        $this->save();

        // Return the plain codes for the user to save (only time they'll see them)
        return $codes;
    }

    /**
     * Verify a recovery code.
     *
     * @param  string  $code
     * @return bool
     */
    public function verifyRecoveryCode(string $code): bool
    {
        if (!$this->recovery_codes) {
            return false;
        }

        $hashedCode = hash('sha256', $code);
        $storedHashedCodes = is_array($this->recovery_codes) ? $this->recovery_codes : [];

        foreach ($storedHashedCodes as $storedHash) {
            if (hash_equals($storedHash, $hashedCode)) {
                // Remove the used code to prevent reuse
                $index = array_search($storedHash, $storedHashedCodes);
                if ($index !== false) {
                    unset($storedHashedCodes[$index]);
                    $this->recovery_codes = array_values($storedHashedCodes);
                    $this->save();
                }
                return true;
            }
        }

        return false;
    }

    /**
     * Check if two-factor authentication is confirmed (user has completed setup).
     *
     * @return bool
     */
    public function isTwoFaConfirmed(): bool
    {
        return $this->two_factor_enabled && $this->two_factor_confirmed_at !== null;
    }

    /**
     * Mark two-factor authentication as confirmed.
     *
     * @return void
     */
    public function confirmTwoFaSetup(): void
    {
        $this->two_factor_confirmed_at = now();
        $this->save();
    }
}
