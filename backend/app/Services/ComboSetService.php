<?php

namespace App\Services;

use App\Models\Category;
use App\Models\Product;
use App\Models\SystemConfig;
use Illuminate\Validation\ValidationException;

class ComboSetService
{
    public const CONFIG_KEY = 'combo_set_config';

    private const ELIGIBLE_FALLBACK_REGEX = '/rice\s*bowl|noodle|ramen|udon/i';

    private const DRINK_FALLBACK_REGEX = '/signature\s*beverage/i';

    /**
     * @return array{
     *     enabled: bool,
     *     addon_price: float,
     *     included_soup: string,
     *     drink_size_label: string,
     *     eligible_category_names: array<int, string>,
     *     drink_category_names: array<int, string>
     * }
     */
    public function getDefaultConfig(): array
    {
        return [
            'enabled' => true,
            'addon_price' => 145.0,
            'included_soup' => 'Miso Soup',
            'drink_size_label' => '12oz',
            'eligible_category_names' => ['Japanese Rice Bowls', 'Japanese Noodles'],
            'drink_category_names' => ['Global Signature Beverages', 'Signature Beverages'],
        ];
    }

    /**
     * @return array{
     *     enabled: bool,
     *     addon_price: float,
     *     included_soup: string,
     *     drink_size_label: string,
     *     eligible_category_names: array<int, string>,
     *     drink_category_names: array<int, string>
     * }
     */
    public function getConfig(): array
    {
        $defaults = $this->getDefaultConfig();
        $raw = null;

        try {
            $raw = SystemConfig::getValue(self::CONFIG_KEY);
        } catch (\Throwable) {
            $raw = null;
        }

        if (is_string($raw) && $raw !== '') {
            $decoded = json_decode($raw, true);
            $raw = is_array($decoded) ? $decoded : null;
        }

        $cfg = is_array($raw) ? array_merge($defaults, $raw) : $defaults;

        $eligibleNames = $this->sanitizeStringList($cfg['eligible_category_names'] ?? null, $defaults['eligible_category_names']);
        $drinkNames = $this->sanitizeStringList($cfg['drink_category_names'] ?? null, $defaults['drink_category_names']);

        return [
            'enabled' => (bool) ($cfg['enabled'] ?? true),
            'addon_price' => is_numeric($cfg['addon_price'] ?? null)
                ? max(0.0, round((float) $cfg['addon_price'], 2))
                : $defaults['addon_price'],
            'included_soup' => trim((string) ($cfg['included_soup'] ?? '')) !== ''
                ? trim((string) $cfg['included_soup'])
                : $defaults['included_soup'],
            'drink_size_label' => trim((string) ($cfg['drink_size_label'] ?? '')) !== ''
                ? trim((string) $cfg['drink_size_label'])
                : $defaults['drink_size_label'],
            'eligible_category_names' => $eligibleNames,
            'drink_category_names' => $drinkNames,
        ];
    }

    /**
     * @param  array<int, string>  $configuredNames
     * @param  array<int, string>  $defaultNames
     * @return array<int, int>
     */
    public function resolveCategoryIds(array $configuredNames, string $fallbackRegex, array $defaultNames = []): array
    {
        $categories = Category::where('is_active', true)->get(['id', 'name']);
        if ($categories->isEmpty()) {
            return [];
        }

        $lowerConfigured = array_map(static fn (string $n): string => mb_strtolower(trim($n)), $configuredNames);
        $ids = [];

        foreach ($categories as $cat) {
            $nameLower = mb_strtolower(trim((string) $cat->name));
            if (in_array($nameLower, $lowerConfigured, true)) {
                $ids[] = (int) $cat->id;
            }
        }

        if (empty($ids) && $configuredNames === $defaultNames) {
            foreach ($categories as $cat) {
                if (preg_match($fallbackRegex, (string) $cat->name) === 1) {
                    $ids[] = (int) $cat->id;
                }
            }
        }

        return array_values(array_unique($ids));
    }

    /**
     * @return array{
     *     enabled: bool,
     *     addon_price: float,
     *     included_soup: string,
     *     drink_size_label: string,
     *     eligible_category_ids: array<int, int>,
     *     eligible_category_names: array<int, string>,
     *     drink_category_ids: array<int, int>,
     *     drink_category_names: array<int, string>,
     *     drink_options: array<int, array{id: int, name: string, category_id: int, category_name: string|null}>
     * }
     */
    public function getPublicPayload(): array
    {
        $cfg = $this->getConfig();
        $defaults = $this->getDefaultConfig();

        $eligibleIds = $this->resolveCategoryIds(
            $cfg['eligible_category_names'],
            self::ELIGIBLE_FALLBACK_REGEX,
            $defaults['eligible_category_names'],
        );

        $drinkIds = $this->resolveCategoryIds(
            $cfg['drink_category_names'],
            self::DRINK_FALLBACK_REGEX,
            $defaults['drink_category_names'],
        );

        $drinks = [];
        if (!empty($drinkIds)) {
            $drinks = Product::with('category')
                ->whereIn('category_id', $drinkIds)
                ->where('is_available', true)
                ->orderBy('name')
                ->get()
                ->map(static fn (Product $p): array => [
                    'id' => (int) $p->id,
                    'name' => (string) $p->name,
                    'category_id' => (int) $p->category_id,
                    'category_name' => $p->category?->name,
                ])
                ->values()
                ->all();
        }

        return [
            'enabled' => $cfg['enabled'],
            'addon_price' => $cfg['addon_price'],
            'included_soup' => $cfg['included_soup'],
            'drink_size_label' => $cfg['drink_size_label'],
            'eligible_category_ids' => $eligibleIds,
            'eligible_category_names' => $cfg['eligible_category_names'],
            'drink_category_ids' => $drinkIds,
            'drink_category_names' => $cfg['drink_category_names'],
            'drink_options' => $drinks,
        ];
    }

    public function isProductEligible(Product $product): bool
    {
        $payload = $this->getPublicPayload();
        if (!$payload['enabled']) {
            return false;
        }

        return in_array((int) $product->category_id, $payload['eligible_category_ids'], true);
    }

    /**
     * Validate and normalize item customizations for Combo Set upgrades.
     *
     * @param  array<string, mixed>|null  $customizations
     * @return array{is_combo: bool, surcharge: float, normalized: array<string, mixed>|null, label: string|null}
     */
    public function resolveComboCustomization(Product $product, ?array $customizations, ?string $specialInstructionsOverride = null): array
    {
        $rawSpecial = $specialInstructionsOverride ?? ($customizations['special_instructions'] ?? null);
        $special = is_string($rawSpecial) ? trim($rawSpecial) : '';
        $hasSpecial = $special !== '';

        $wantsCombo = is_array($customizations) && !empty($customizations['combo_set']);
        if (!$wantsCombo) {
            return [
                'is_combo' => false,
                'surcharge' => 0.0,
                'normalized' => $hasSpecial ? ['special_instructions' => $special] : null,
                'label' => null,
            ];
        }

        $payload = $this->getPublicPayload();
        if (!$payload['enabled']) {
            throw ValidationException::withMessages([
                'customizations' => ['Combo Set Add-On is currently disabled.'],
            ]);
        }

        if (!in_array((int) $product->category_id, $payload['eligible_category_ids'], true)) {
            throw ValidationException::withMessages([
                'customizations' => ['Combo Set upgrade is only available for eligible Rice Bowls and Noodles.'],
            ]);
        }

        if (empty($payload['drink_options'])) {
            throw ValidationException::withMessages([
                'customizations' => ['No combo drinks are currently available. Please check Combo Set settings.'],
            ]);
        }

        $requestedDrinkId = isset($customizations['combo_drink_id']) && is_numeric($customizations['combo_drink_id'])
            ? (int) $customizations['combo_drink_id']
            : null;
        $requestedDrinkName = isset($customizations['combo_drink_name']) && is_string($customizations['combo_drink_name'])
            ? mb_strtolower(trim($customizations['combo_drink_name']))
            : '';

        $matchedDrink = null;
        foreach ($payload['drink_options'] as $option) {
            if ($requestedDrinkId !== null && (int) $option['id'] === $requestedDrinkId) {
                $matchedDrink = $option;
                break;
            }
            if ($requestedDrinkName !== '' && mb_strtolower(trim($option['name'])) === $requestedDrinkName) {
                $matchedDrink = $option;
                break;
            }
        }

        if ($matchedDrink === null) {
            throw ValidationException::withMessages([
                'customizations' => ['Please select a valid available drink for your Combo Set upgrade.'],
            ]);
        }

        $price = (float) $payload['addon_price'];
        $soup = (string) $payload['included_soup'];
        $size = (string) $payload['drink_size_label'];

        $normalized = [
            'combo_set' => true,
            'combo_price' => $price,
            'combo_soup' => $soup,
            'combo_drink_id' => (int) $matchedDrink['id'],
            'combo_drink_name' => (string) $matchedDrink['name'],
            'combo_drink_size' => $size,
        ];

        if ($hasSpecial) {
            $normalized['special_instructions'] = $special;
        }

        $priceFormatted = fmod($price, 1.0) === 0.0
            ? number_format($price, 0)
            : number_format($price, 2);

        return [
            'is_combo' => true,
            'surcharge' => $price,
            'normalized' => $normalized,
            'label' => "Combo Set (+₱{$priceFormatted}): {$soup} + {$size} {$matchedDrink['name']}",
        ];
    }

    /**
     * Build a deterministic line signature so Ala Carte and Combo variants stay separate.
     *
     * @param  array<string, mixed>|null  $customizations
     */
    public function customizationSignature(?array $customizations): string
    {
        if (is_array($customizations) && !empty($customizations['combo_set'])) {
            return 'combo:' . (int) ($customizations['combo_drink_id'] ?? 0);
        }

        return 'alacarte';
    }

    /**
     * Compute the effective unit price for a stored cart/order item.
     *
     * @param  array<string, mixed>|null  $customizations
     */
    public function effectiveUnitPrice(float $basePrice, ?array $customizations): float
    {
        if (is_array($customizations) && !empty($customizations['combo_set'])) {
            $surcharge = isset($customizations['combo_price']) && is_numeric($customizations['combo_price'])
                ? max(0.0, (float) $customizations['combo_price'])
                : (float) $this->getConfig()['addon_price'];

            return round($basePrice + $surcharge, 2);
        }

        return round($basePrice, 2);
    }

    /**
     * @param  array<int, string>  $fallback
     * @return array<int, string>
     */
    private function sanitizeStringList(mixed $value, array $fallback): array
    {
        if (!is_array($value)) {
            return $fallback;
        }

        $cleaned = [];
        foreach ($value as $entry) {
            if (!is_string($entry)) {
                continue;
            }
            $trimmed = trim($entry);
            if ($trimmed !== '') {
                $cleaned[] = $trimmed;
            }
        }

        return array_values(array_unique($cleaned));
    }
}
