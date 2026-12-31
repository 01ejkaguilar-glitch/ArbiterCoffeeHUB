<?php

namespace App\Services;

use App\Models\Product;
use Illuminate\Validation\ValidationException;

class ProductCustomizationService
{
    /**
     * Parse and normalize a product's stored customization_options schema.
     *
     * @return array{
     *     size: array<int, array{label: string, price: float}>,
     *     add_ons: array<int, array{label: string, price_delta: float}>,
     *     temperature: array<int, string>,
     *     style: array<int, string>
     * }
     */
    public function parseOptions(mixed $raw): array
    {
        if (is_string($raw) && trim($raw) !== '') {
            $decoded = json_decode($raw, true);
            $raw = is_array($decoded) ? $decoded : null;
        }

        if (!is_array($raw)) {
            return [
                'size' => [],
                'add_ons' => [],
                'temperature' => [],
                'style' => [],
            ];
        }

        $sizes = [];
        if (isset($raw['size']) && is_array($raw['size'])) {
            foreach ($raw['size'] as $entry) {
                if (!is_array($entry)) {
                    continue;
                }
                $label = trim((string) ($entry['label'] ?? ''));
                if ($label === '' || !isset($entry['price']) || !is_numeric($entry['price'])) {
                    continue;
                }
                $price = max(0.0, round((float) $entry['price'], 2));
                $sizes[] = ['label' => $label, 'price' => $price];
            }
        }

        $addOns = [];
        if (isset($raw['add_ons']) && is_array($raw['add_ons'])) {
            foreach ($raw['add_ons'] as $entry) {
                if (!is_array($entry)) {
                    continue;
                }
                $label = trim((string) ($entry['label'] ?? ''));
                $deltaRaw = $entry['price_delta'] ?? ($entry['price'] ?? null);
                if ($label === '' || $deltaRaw === null || !is_numeric($deltaRaw)) {
                    continue;
                }
                $delta = max(0.0, round((float) $deltaRaw, 2));
                $addOns[] = ['label' => $label, 'price_delta' => $delta];
            }
        }

        return [
            'size' => $sizes,
            'add_ons' => $addOns,
            'temperature' => $this->sanitizeChoiceList($raw['temperature'] ?? null),
            'style' => $this->sanitizeChoiceList($raw['style'] ?? null),
        ];
    }

    /**
     * Sanitize admin-provided customization_options for DB storage.
     * Returns null when all groups are empty so plain products stay opt-out.
     *
     * @return array<string, mixed>|null
     */
    public function sanitizeOptionsForStorage(mixed $raw): ?array
    {
        $parsed = $this->parseOptions($raw);
        $clean = [];

        foreach (['size', 'add_ons', 'temperature', 'style'] as $key) {
            if (!empty($parsed[$key])) {
                $clean[$key] = array_values($parsed[$key]);
            }
        }

        return empty($clean) ? null : $clean;
    }

    /**
     * Resolve and strictly validate requested modifiers (size, add-ons, temperature,
     * style, combo set, and special instructions) against a product's allowed schema.
     *
     * @param  array<string, mixed>|null  $customizations
     * @return array{unit_price: float, normalized: array<string, mixed>|null, modifier_summary: string|null, is_combo: bool}
     */
    public function resolveForProduct(Product $product, ?array $customizations, ?string $specialInstructionsOverride = null): array
    {
        $opts = $this->parseOptions($product->customization_options);
        $input = is_array($customizations) ? $customizations : [];

        $basePrice = (float) $product->price;
        $addOnTotal = 0.0;
        $normalized = [];

        // 1. Size / Volume (supports both lower and higher oz/mL prices)
        $requestedSize = isset($input['size']) && is_string($input['size']) ? trim($input['size']) : '';
        if ($requestedSize !== '') {
            if (empty($opts['size'])) {
                throw ValidationException::withMessages([
                    'customizations' => ['This product does not support size options.'],
                ]);
            }

            $matchedSize = $this->findByLabel($opts['size'], $requestedSize);
            if ($matchedSize === null) {
                throw ValidationException::withMessages([
                    'customizations' => ["Selected size \"{$requestedSize}\" is not available for {$product->name}."],
                ]);
            }

            $basePrice = (float) $matchedSize['price'];
            $normalized['size'] = $matchedSize['label'];
            $normalized['size_price'] = $basePrice;
        } elseif (!empty($opts['size'])) {
            $defaultSize = $this->pickDefaultSize($opts['size'], (float) $product->price);
            $basePrice = (float) $defaultSize['price'];
            $normalized['size'] = $defaultSize['label'];
            $normalized['size_price'] = $basePrice;
        }

        // 2. Add-Ons (multi-select, additive price_delta)
        $rawAddOns = $input['add_ons'] ?? null;
        if (is_array($rawAddOns) && count($rawAddOns) > 0) {
            if (empty($opts['add_ons'])) {
                throw ValidationException::withMessages([
                    'customizations' => ['This product does not support add-ons.'],
                ]);
            }

            $selectedAddOns = [];
            $seenLabels = [];

            foreach ($rawAddOns as $entry) {
                $label = '';
                if (is_string($entry)) {
                    $label = trim($entry);
                } elseif (is_array($entry) && isset($entry['label']) && is_string($entry['label'])) {
                    $label = trim($entry['label']);
                }

                if ($label === '') {
                    continue;
                }

                $matched = $this->findByLabel($opts['add_ons'], $label);
                if ($matched === null) {
                    throw ValidationException::withMessages([
                        'customizations' => ["Add-on \"{$label}\" is not available for {$product->name}."],
                    ]);
                }

                $lower = mb_strtolower($matched['label']);
                if (isset($seenLabels[$lower])) {
                    continue;
                }
                $seenLabels[$lower] = true;

                $delta = (float) $matched['price_delta'];
                $addOnTotal += $delta;
                $selectedAddOns[] = [
                    'label' => $matched['label'],
                    'price_delta' => $delta,
                ];
            }

            if (!empty($selectedAddOns)) {
                $normalized['add_ons'] = $selectedAddOns;
            }
        }

        // 3. Temperature
        $requestedTemp = isset($input['temperature']) && is_string($input['temperature']) ? trim($input['temperature']) : '';
        if ($requestedTemp !== '') {
            if (empty($opts['temperature'])) {
                throw ValidationException::withMessages([
                    'customizations' => ['This product does not support temperature options.'],
                ]);
            }
            $matchedTemp = $this->findChoice($opts['temperature'], $requestedTemp);
            if ($matchedTemp === null) {
                throw ValidationException::withMessages([
                    'customizations' => ["Selected temperature \"{$requestedTemp}\" is not available for {$product->name}."],
                ]);
            }
            $normalized['temperature'] = $matchedTemp;
        }

        // 4. Style
        $requestedStyle = isset($input['style']) && is_string($input['style']) ? trim($input['style']) : '';
        if ($requestedStyle !== '') {
            if (empty($opts['style'])) {
                throw ValidationException::withMessages([
                    'customizations' => ['This product does not support style options.'],
                ]);
            }
            $matchedStyle = $this->findChoice($opts['style'], $requestedStyle);
            if ($matchedStyle === null) {
                throw ValidationException::withMessages([
                    'customizations' => ["Selected style \"{$requestedStyle}\" is not available for {$product->name}."],
                ]);
            }
            $normalized['style'] = $matchedStyle;
        }

        // 5. Combo Set + Special Instructions
        $combo = app(ComboSetService::class)->resolveComboCustomization($product, $input, $specialInstructionsOverride);
        if (is_array($combo['normalized'])) {
            foreach ($combo['normalized'] as $key => $val) {
                $normalized[$key] = $val;
            }
        }

        $unitPrice = round($basePrice + $addOnTotal + $combo['surcharge'], 2);
        $finalNormalized = empty($normalized) ? null : $normalized;

        return [
            'unit_price' => $unitPrice,
            'normalized' => $finalNormalized,
            'modifier_summary' => $this->formatModifierSummary($finalNormalized),
            'is_combo' => $combo['is_combo'],
        ];
    }

    /**
     * Build a deterministic signature so different sizes/add-ons/options/combos
     * stay on separate cart and POS lines.
     *
     * @param  array<string, mixed>|null  $customizations
     */
    public function lineSignature(?array $customizations): string
    {
        if (!is_array($customizations) || empty($customizations)) {
            return 'plain';
        }

        $parts = [];

        if (!empty($customizations['size'])) {
            $parts[] = 'sz:' . mb_strtolower(trim((string) $customizations['size']));
        }
        if (!empty($customizations['temperature'])) {
            $parts[] = 'tmp:' . mb_strtolower(trim((string) $customizations['temperature']));
        }
        if (!empty($customizations['style'])) {
            $parts[] = 'sty:' . mb_strtolower(trim((string) $customizations['style']));
        }
        if (!empty($customizations['add_ons']) && is_array($customizations['add_ons'])) {
            $labels = [];
            foreach ($customizations['add_ons'] as $entry) {
                $label = is_array($entry) ? (string) ($entry['label'] ?? '') : (string) $entry;
                if (trim($label) !== '') {
                    $labels[] = mb_strtolower(trim($label));
                }
            }
            sort($labels);
            if (!empty($labels)) {
                $parts[] = 'ao:' . implode(',', $labels);
            }
        }
        if (!empty($customizations['combo_set'])) {
            $parts[] = 'combo:' . (int) ($customizations['combo_drink_id'] ?? 0);
        }

        return empty($parts) ? 'plain' : implode('|', $parts);
    }

    /**
     * Compute effective unit price for an already-stored cart or order item.
     *
     * @param  array<string, mixed>|null  $customizations
     */
    public function effectiveUnitPrice(Product $product, ?array $customizations): float
    {
        $base = (float) $product->price;
        if (!is_array($customizations) || empty($customizations)) {
            return round($base, 2);
        }

        if (!empty($customizations['size']) && isset($customizations['size_price']) && is_numeric($customizations['size_price'])) {
            $base = max(0.0, (float) $customizations['size_price']);
        }

        $addOnSum = 0.0;
        if (!empty($customizations['add_ons']) && is_array($customizations['add_ons'])) {
            foreach ($customizations['add_ons'] as $entry) {
                if (is_array($entry) && isset($entry['price_delta']) && is_numeric($entry['price_delta'])) {
                    $addOnSum += max(0.0, (float) $entry['price_delta']);
                }
            }
        }

        $comboSum = 0.0;
        if (!empty($customizations['combo_set'])) {
            $comboSum = isset($customizations['combo_price']) && is_numeric($customizations['combo_price'])
                ? max(0.0, (float) $customizations['combo_price'])
                : (float) app(ComboSetService::class)->getConfig()['addon_price'];
        }

        return round($base + $addOnSum + $comboSum, 2);
    }

    /**
     * Format a compact single-line summary for receipts and order logs.
     *
     * @param  array<string, mixed>|null  $customizations
     */
    public function formatModifierSummary(?array $customizations): ?string
    {
        if (!is_array($customizations) || empty($customizations)) {
            return null;
        }

        $parts = [];

        if (!empty($customizations['size'])) {
            $parts[] = (string) $customizations['size'];
        }
        if (!empty($customizations['temperature'])) {
            $parts[] = (string) $customizations['temperature'];
        }
        if (!empty($customizations['style'])) {
            $parts[] = (string) $customizations['style'];
        }
        if (!empty($customizations['add_ons']) && is_array($customizations['add_ons'])) {
            foreach ($customizations['add_ons'] as $entry) {
                $label = is_array($entry) ? trim((string) ($entry['label'] ?? '')) : trim((string) $entry);
                if ($label !== '') {
                    $parts[] = "+ {$label}";
                }
            }
        }
        if (!empty($customizations['combo_set']) && !empty($customizations['combo_drink_name'])) {
            $soup = (string) ($customizations['combo_soup'] ?? 'Miso Soup');
            $size = (string) ($customizations['combo_drink_size'] ?? '12oz');
            $parts[] = "Combo: {$soup} + {$size} {$customizations['combo_drink_name']}";
        }

        return empty($parts) ? null : implode(' · ', $parts);
    }

    /**
     * @return array<int, string>
     */
    private function sanitizeChoiceList(mixed $raw): array
    {
        if (!is_array($raw)) {
            return [];
        }

        $out = [];
        $seen = [];
        foreach ($raw as $entry) {
            if (!is_string($entry)) {
                continue;
            }
            $trimmed = trim($entry);
            $lower = mb_strtolower($trimmed);
            if ($trimmed === '' || isset($seen[$lower])) {
                continue;
            }
            $seen[$lower] = true;
            $out[] = $trimmed;
        }

        return $out;
    }

    /**
     * @param  array<int, array<string, mixed>>  $list
     * @return array<string, mixed>|null
     */
    private function findByLabel(array $list, string $label): ?array
    {
        $target = mb_strtolower(trim($label));
        foreach ($list as $entry) {
            if (mb_strtolower(trim((string) ($entry['label'] ?? ''))) === $target) {
                return $entry;
            }
        }

        return null;
    }

    /**
     * @param  array<int, string>  $choices
     */
    private function findChoice(array $choices, string $value): ?string
    {
        $target = mb_strtolower(trim($value));
        foreach ($choices as $choice) {
            if (mb_strtolower(trim($choice)) === $target) {
                return $choice;
            }
        }

        return null;
    }

    /**
     * @param  array<int, array{label: string, price: float}>  $sizes
     * @return array{label: string, price: float}
     */
    private function pickDefaultSize(array $sizes, float $basePrice): array
    {
        foreach ($sizes as $entry) {
            if (abs((float) $entry['price'] - $basePrice) < 0.01) {
                return $entry;
            }
        }

        return $sizes[0];
    }
}
