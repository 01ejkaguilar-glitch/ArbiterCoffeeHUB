<?php

namespace App\Services;

use App\Models\CoffeeBean;
use App\Models\CustomerProfile;
use App\Models\Product;
use App\Models\User;
use Illuminate\Support\Facades\DB;

/**
 * Specialty Coffee Taste Profile Engine.
 *
 * Grounded in SCA sensory lexicon families, processing methods, brew styles,
 * cupping acidity, serving temperature, and milk preferences — without commercial
 * syrup/sweetness presets.
 */
class TasteProfileService
{
    public const FAMILY_LABELS = [
        'floral' => 'Floral',
        'fruity' => 'Fruity',
        'sour-fermented' => 'Bright / Fermented',
        'green-vegetative' => 'Herbal / Green',
        'roasted' => 'Roasted',
        'spices' => 'Spices',
        'nutty-cocoa' => 'Nutty / Cocoa',
        'sweet' => 'Sweet',
        'other' => 'Earthy / Classic',
    ];

    public const FAMILY_KEYWORDS = [
        'floral' => ['floral', 'jasmine', 'rose', 'chamomile', 'lavender', 'blossom', 'bergamot', 'black tea', 'tea', 'honeysuckle', 'hibiscus'],
        'fruity' => ['fruity', 'berry', 'blueberry', 'strawberry', 'raspberry', 'blackberry', 'citrus', 'lemon', 'lime', 'orange', 'grapefruit', 'peach', 'apricot', 'plum', 'cherry', 'mango', 'tropical', 'pineapple', 'passion', 'apple', 'pear', 'grape', 'dried fruit', 'raisin', 'fig'],
        'sour-fermented' => ['sour', 'fermented', 'winey', 'wine', 'boozy', 'tangy', 'citric', 'malic', 'tart', 'bright', 'juicy', 'acidity'],
        'green-vegetative' => ['green', 'herbal', 'herb', 'sage', 'mint', 'eucalyptus', 'vegetative', 'grassy', 'earthy herb', 'olive'],
        'roasted' => ['roasted', 'roast', 'toast', 'toasted', 'smoky', 'smoke', 'tobacco', 'cedar', 'cereal', 'malt', 'malty', 'grain', 'dark roast', 'ashy'],
        'spices' => ['spice', 'spices', 'spicy', 'cinnamon', 'clove', 'nutmeg', 'cardamom', 'anise', 'pepper', 'brown spice', 'ginger'],
        'nutty-cocoa' => ['nutty', 'nut', 'almond', 'hazelnut', 'peanut', 'walnut', 'pecan', 'macadamia', 'cocoa', 'chocolate', 'dark chocolate', 'milk chocolate', 'dark cocoa', 'cacao'],
        'sweet' => ['sweet', 'caramel', 'brown sugar', 'honey', 'molasses', 'maple', 'vanilla', 'toffee', 'butterscotch', 'panela', 'sugar', 'cane', 'nougat', 'marshmallow'],
        'other' => ['earthy', 'woody', 'paper', 'classic', 'smooth', 'creamy'],
    ];

    public const PROCESS_LABELS = [
        'washed' => 'Washed',
        'honey' => 'Honey',
        'natural' => 'Natural',
    ];

    public const BREW_STYLE_LABELS = [
        'pour_over' => 'Pour-Over / Filter',
        'espresso' => 'Espresso / Black',
        'milk_craft' => 'Milk-Craft',
        'cold_brew' => 'Cold Brew / Infused',
    ];

    public const SERVING_TEMP_LABELS = [
        'hot' => 'Hot',
        'iced' => 'Iced',
    ];

    public const ACIDITY_LABELS = [
        'bright' => 'Bright & Lively',
        'balanced' => 'Balanced',
        'low' => 'Low & Smooth',
    ];

    public const MILK_LABELS = [
        'black' => 'Black / No Milk',
        'dairy' => 'Whole Dairy',
        'oat' => 'Oat / Plant-Based',
    ];

    /**
     * Extract a normalized specialty taste profile from a raw taste_preferences array.
     *
     * @param  array<string, mixed>|null  $raw
     * @return array{
     *     flavor_families: array<int, string>,
     *     flavor_notes: array<int, string>,
     *     favorite_roast: string|null,
     *     brew_style: string|null,
     *     serving_temp: string|null,
     *     acidity_level: string|null,
     *     milk_preference: string|null,
     *     has_profile: bool
     * }
     */
    public function extractFromArray(?array $raw): array
    {
        $raw = is_array($raw) ? $raw : [];

        $families = [];
        if (isset($raw['flavor_families']) && is_array($raw['flavor_families'])) {
            foreach ($raw['flavor_families'] as $fam) {
                if (is_string($fam)) {
                    $id = strtolower(trim($fam));
                    if (array_key_exists($id, self::FAMILY_LABELS) && !in_array($id, $families, true)) {
                        $families[] = $id;
                    }
                }
            }
        }

        $notes = [];
        if (isset($raw['flavor_notes']) && is_array($raw['flavor_notes'])) {
            foreach ($raw['flavor_notes'] as $note) {
                if (is_string($note) && trim($note) !== '') {
                    $trimmed = trim($note);
                    if (!in_array($trimmed, $notes, true)) {
                        $notes[] = $trimmed;
                    }
                }
            }
        } elseif (!empty($raw['taste_notes']) && is_string($raw['taste_notes'])) {
            foreach (explode(',', $raw['taste_notes']) as $part) {
                $trimmed = trim($part);
                if ($trimmed !== '' && !in_array($trimmed, $notes, true)) {
                    $notes[] = $trimmed;
                }
            }
        }

        $roast = $this->normalizeChoice($raw['favorite_roast'] ?? null, array_keys(self::PROCESS_LABELS));
        $brewStyle = $this->normalizeChoice($raw['brew_style'] ?? null, array_keys(self::BREW_STYLE_LABELS));
        $servingTemp = $this->normalizeChoice($raw['serving_temp'] ?? null, array_keys(self::SERVING_TEMP_LABELS));
        $acidityLevel = $this->normalizeChoice($raw['acidity_level'] ?? null, array_keys(self::ACIDITY_LABELS));
        $milkPref = $this->normalizeChoice($raw['milk_preference'] ?? null, array_keys(self::MILK_LABELS));

        $hasProfile = !empty($families)
            || !empty($notes)
            || $roast !== null
            || $brewStyle !== null
            || $servingTemp !== null
            || $acidityLevel !== null
            || $milkPref !== null;

        return [
            'flavor_families' => $families,
            'flavor_notes' => $notes,
            'favorite_roast' => $roast,
            'brew_style' => $brewStyle,
            'serving_temp' => $servingTemp,
            'acidity_level' => $acidityLevel,
            'milk_preference' => $milkPref,
            'has_profile' => $hasProfile,
        ];
    }

    /**
     * Extract normalized taste profile for a user (customer_profiles.taste_preferences,
     * falling back to legacy taste_profiles table when empty).
     *
     * @return array{
     *     flavor_families: array<int, string>,
     *     flavor_notes: array<int, string>,
     *     favorite_roast: string|null,
     *     brew_style: string|null,
     *     serving_temp: string|null,
     *     acidity_level: string|null,
     *     milk_preference: string|null,
     *     has_profile: bool
     * }
     */
    public function extractForUser(User $user): array
    {
        $user->loadMissing('customerProfile');
        $raw = $user->customerProfile?->taste_preferences;

        if (is_string($raw) && $raw !== '') {
            $decoded = json_decode($raw, true);
            $raw = is_array($decoded) ? $decoded : null;
        }

        $profile = $this->extractFromArray(is_array($raw) ? $raw : null);
        if ($profile['has_profile']) {
            return $profile;
        }

        // Legacy fallback: taste_profiles table
        try {
            $legacy = DB::table('taste_profiles')->where('customer_id', $user->id)->first();
            if ($legacy) {
                $notes = [];
                if (!empty($legacy->flavor_preferences)) {
                    $decoded = is_string($legacy->flavor_preferences)
                        ? json_decode($legacy->flavor_preferences, true)
                        : $legacy->flavor_preferences;
                    if (is_array($decoded)) {
                        $notes = $decoded;
                    }
                }

                return $this->extractFromArray([
                    'favorite_roast' => $legacy->favorite_roast ?? null,
                    'flavor_notes' => $notes,
                ]);
            }
        } catch (\Throwable) {
            // Table optional in stripped environments
        }

        return $profile;
    }

    /**
     * Score a coffee bean against a normalized taste profile.
     *
     * @param  array<string, mixed>  $profile
     * @return array{score: int, match_percent: int, matched_labels: array<int, string>}
     */
    public function scoreBean(CoffeeBean $bean, array $profile): array
    {
        if (empty($profile['has_profile'])) {
            return ['score' => 0, 'match_percent' => 0, 'matched_labels' => []];
        }

        $notesRaw = strtolower((string) ($bean->tasting_notes ?? ''));
        $processRaw = strtolower((string) ($bean->processing_method ?? ''));
        $elevationNum = $bean->elevation ? (int) filter_var($bean->elevation, FILTER_SANITIZE_NUMBER_INT) : 0;

        $score = 0;
        $maxPossible = 0;
        $matched = [];

        // 1. Flavor families (+20 per matching family)
        foreach ($profile['flavor_families'] ?? [] as $famId) {
            $maxPossible += 20;
            $keywords = self::FAMILY_KEYWORDS[$famId] ?? [];
            foreach ($keywords as $kw) {
                if ($notesRaw !== '' && str_contains($notesRaw, $kw)) {
                    $score += 20;
                    $label = self::FAMILY_LABELS[$famId] ?? $famId;
                    if (!in_array($label, $matched, true)) {
                        $matched[] = $label;
                    }
                    break;
                }
            }
        }

        // 2. Specific tasting notes (+12 each — evaluate ALL notes, no premature break)
        foreach ($profile['flavor_notes'] ?? [] as $note) {
            $maxPossible += 12;
            $lower = strtolower(trim((string) $note));
            if ($lower !== '' && $notesRaw !== '' && str_contains($notesRaw, $lower)) {
                $score += 12;
                if (!in_array($note, $matched, true)) {
                    $matched[] = $note;
                }
            }
        }

        // 3. Processing method (+15)
        if (!empty($profile['favorite_roast'])) {
            $maxPossible += 15;
            if ($processRaw !== '' && str_contains($processRaw, strtolower($profile['favorite_roast']))) {
                $score += 15;
                $label = (self::PROCESS_LABELS[$profile['favorite_roast']] ?? ucfirst($profile['favorite_roast'])) . ' Process';
                if (!in_array($label, $matched, true)) {
                    $matched[] = $label;
                }
            }
        }

        // 4. Cupping acidity balance (+10)
        if (!empty($profile['acidity_level'])) {
            $maxPossible += 10;
            $acidityMatch = match ($profile['acidity_level']) {
                'bright' => str_contains($processRaw, 'washed')
                    || str_contains($notesRaw, 'citrus')
                    || str_contains($notesRaw, 'berry')
                    || str_contains($notesRaw, 'floral')
                    || str_contains($notesRaw, 'bright')
                    || $elevationNum >= 1500,
                'balanced' => str_contains($processRaw, 'honey')
                    || str_contains($notesRaw, 'caramel')
                    || str_contains($notesRaw, 'stone')
                    || str_contains($notesRaw, 'sweet'),
                'low' => str_contains($processRaw, 'natural')
                    || str_contains($notesRaw, 'cocoa')
                    || str_contains($notesRaw, 'chocolate')
                    || str_contains($notesRaw, 'nutty')
                    || str_contains($notesRaw, 'earthy')
                    || str_contains($notesRaw, 'roast'),
                default => false,
            };

            if ($acidityMatch) {
                $score += 10;
                $label = self::ACIDITY_LABELS[$profile['acidity_level']] ?? 'Acidity Match';
                if (!in_array($label, $matched, true)) {
                    $matched[] = $label;
                }
            }
        }

        $matchPercent = 0;
        if ($score > 0) {
            $matchPercent = (int) min(99, max(45, round(($score / max(20, $maxPossible)) * 100)));
        }

        return [
            'score' => $score,
            'match_percent' => $matchPercent,
            'matched_labels' => $matched,
        ];
    }

    /**
     * Score a menu product against a normalized specialty taste profile.
     *
     * @param  array<string, mixed>  $profile
     * @return array{score: int, reason: string|null}
     */
    public function scoreProduct(Product $product, array $profile): array
    {
        if (empty($profile['has_profile'])) {
            return ['score' => 0, 'reason' => null];
        }

        $categoryName = strtolower((string) ($product->category?->name ?? ''));
        $haystack = strtolower(trim(($product->name ?? '') . ' ' . ($product->description ?? '') . ' ' . $categoryName));

        $score = 0;
        $reasons = [];

        if (!empty($profile['brew_style'])) {
            $match = match ($profile['brew_style']) {
                'pour_over' => str_contains($haystack, 'pour') || str_contains($haystack, 'v60') || str_contains($haystack, 'filter') || str_contains($haystack, 'single origin') || str_contains($haystack, 'hand'),
                'espresso' => str_contains($haystack, 'espresso') || str_contains($haystack, 'americano') || str_contains($haystack, 'long black') || str_contains($haystack, 'cortado'),
                'milk_craft' => str_contains($haystack, 'latte') || str_contains($haystack, 'cappuccino') || str_contains($haystack, 'flat white') || str_contains($haystack, 'mocha') || str_contains($haystack, 'spanish'),
                'cold_brew' => str_contains($haystack, 'cold brew') || str_contains($haystack, 'infused') || str_contains($haystack, 'tonic') || str_contains($haystack, 'flash'),
                default => false,
            };
            if ($match) {
                $score += 20;
                $reasons[] = self::BREW_STYLE_LABELS[$profile['brew_style']];
            }
        }

        if (!empty($profile['serving_temp'])) {
            $tempMatch = match ($profile['serving_temp']) {
                'iced' => str_contains($haystack, 'iced') || str_contains($haystack, 'cold') || str_contains($haystack, 'over ice'),
                'hot' => str_contains($haystack, 'hot') || str_contains($haystack, 'espresso') || str_contains($haystack, 'pour'),
                default => false,
            };
            if ($tempMatch) {
                $score += 12;
                $reasons[] = self::SERVING_TEMP_LABELS[$profile['serving_temp']];
            }
        }

        if (!empty($profile['milk_preference'])) {
            $milkMatch = match ($profile['milk_preference']) {
                'black' => str_contains($haystack, 'americano') || str_contains($haystack, 'espresso') || str_contains($haystack, 'cold brew') || str_contains($haystack, 'pour') || str_contains($haystack, 'long black') || str_contains($haystack, 'black'),
                'oat' => str_contains($haystack, 'oat') || str_contains($haystack, 'latte') || str_contains($haystack, 'matcha'),
                'dairy' => str_contains($haystack, 'latte') || str_contains($haystack, 'cappuccino') || str_contains($haystack, 'cortado') || str_contains($haystack, 'flat white'),
                default => false,
            };
            if ($milkMatch) {
                $score += 10;
            }
        }

        foreach ($profile['flavor_families'] ?? [] as $famId) {
            foreach (self::FAMILY_KEYWORDS[$famId] ?? [] as $kw) {
                if (str_contains($haystack, $kw)) {
                    $score += 15;
                    $label = self::FAMILY_LABELS[$famId] ?? $famId;
                    if (!in_array($label, $reasons, true)) {
                        $reasons[] = $label;
                    }
                    break;
                }
            }
        }

        foreach ($profile['flavor_notes'] ?? [] as $note) {
            $lower = strtolower(trim((string) $note));
            if ($lower !== '' && str_contains($haystack, $lower)) {
                $score += 10;
                if (!in_array($note, $reasons, true)) {
                    $reasons[] = $note;
                }
            }
        }

        $reason = !empty($reasons)
            ? 'Matches your ' . implode(' · ', array_slice($reasons, 0, 2)) . ' palate'
            : null;

        return ['score' => $score, 'reason' => $reason];
    }

    /**
     * Format compact specialty palate summary for POS QR scan display.
     *
     * @return array<string, mixed>|null
     */
    public function formatPosSummary(User $user): ?array
    {
        $profile = $this->extractForUser($user);
        if (!$profile['has_profile']) {
            return null;
        }

        $familyLabels = array_values(array_filter(array_map(
            fn (string $id) => self::FAMILY_LABELS[$id] ?? null,
            $profile['flavor_families']
        )));

        $parts = array_slice($familyLabels, 0, 2);
        if ($profile['favorite_roast']) {
            $parts[] = self::PROCESS_LABELS[$profile['favorite_roast']] ?? ucfirst($profile['favorite_roast']);
        }
        if ($profile['brew_style']) {
            $parts[] = self::BREW_STYLE_LABELS[$profile['brew_style']] ?? $profile['brew_style'];
        }
        if ($profile['serving_temp']) {
            $parts[] = self::SERVING_TEMP_LABELS[$profile['serving_temp']] ?? $profile['serving_temp'];
        }
        if ($profile['milk_preference']) {
            $parts[] = self::MILK_LABELS[$profile['milk_preference']] ?? $profile['milk_preference'];
        }
        if ($profile['acidity_level'] && count($parts) < 5) {
            $parts[] = self::ACIDITY_LABELS[$profile['acidity_level']] ?? $profile['acidity_level'];
        }

        return [
            'has_profile' => true,
            'families' => $familyLabels,
            'notes' => array_slice($profile['flavor_notes'], 0, 5),
            'process' => $profile['favorite_roast'] ? (self::PROCESS_LABELS[$profile['favorite_roast']] ?? $profile['favorite_roast']) : null,
            'brew_style' => $profile['brew_style'] ? (self::BREW_STYLE_LABELS[$profile['brew_style']] ?? $profile['brew_style']) : null,
            'serving_temp' => $profile['serving_temp'] ? (self::SERVING_TEMP_LABELS[$profile['serving_temp']] ?? $profile['serving_temp']) : null,
            'acidity_level' => $profile['acidity_level'] ? (self::ACIDITY_LABELS[$profile['acidity_level']] ?? $profile['acidity_level']) : null,
            'milk_preference' => $profile['milk_preference'] ? (self::MILK_LABELS[$profile['milk_preference']] ?? $profile['milk_preference']) : null,
            'headline' => implode(' · ', $parts),
        ];
    }

    /**
     * Aggregate anonymized customer palate preferences for Admin Analytics.
     *
     * @return array<string, mixed>
     */
    public function aggregateShopPalateDemand(): array
    {
        $totalProfiles = 0;
        $familyCounts = [];
        $processCounts = [];
        $brewCounts = [];
        $tempCounts = [];
        $acidityCounts = [];
        $milkCounts = [];
        $noteCounts = [];

        $profiles = CustomerProfile::query()
            ->whereNotNull('taste_preferences')
            ->get(['taste_preferences']);

        foreach ($profiles as $row) {
            $raw = $row->taste_preferences;
            if (is_string($raw) && $raw !== '') {
                $decoded = json_decode($raw, true);
                $raw = is_array($decoded) ? $decoded : null;
            }
            $extracted = $this->extractFromArray(is_array($raw) ? $raw : null);
            if (!$extracted['has_profile']) {
                continue;
            }

            $totalProfiles++;

            foreach ($extracted['flavor_families'] as $id) {
                $familyCounts[$id] = ($familyCounts[$id] ?? 0) + 1;
            }
            if ($extracted['favorite_roast']) {
                $id = $extracted['favorite_roast'];
                $processCounts[$id] = ($processCounts[$id] ?? 0) + 1;
            }
            if ($extracted['brew_style']) {
                $id = $extracted['brew_style'];
                $brewCounts[$id] = ($brewCounts[$id] ?? 0) + 1;
            }
            if ($extracted['serving_temp']) {
                $id = $extracted['serving_temp'];
                $tempCounts[$id] = ($tempCounts[$id] ?? 0) + 1;
            }
            if ($extracted['acidity_level']) {
                $id = $extracted['acidity_level'];
                $acidityCounts[$id] = ($acidityCounts[$id] ?? 0) + 1;
            }
            if ($extracted['milk_preference']) {
                $id = $extracted['milk_preference'];
                $milkCounts[$id] = ($milkCounts[$id] ?? 0) + 1;
            }
            foreach ($extracted['flavor_notes'] as $note) {
                $noteCounts[$note] = ($noteCounts[$note] ?? 0) + 1;
            }
        }

        arsort($noteCounts);
        $topNotes = [];
        foreach (array_slice($noteCounts, 0, 10, true) as $note => $count) {
            $topNotes[] = ['note' => $note, 'count' => $count];
        }

        return [
            'total_profiles' => $totalProfiles,
            'flavor_families' => $this->formatBucket($familyCounts, self::FAMILY_LABELS, $totalProfiles),
            'processing_styles' => $this->formatBucket($processCounts, self::PROCESS_LABELS, $totalProfiles),
            'brew_styles' => $this->formatBucket($brewCounts, self::BREW_STYLE_LABELS, $totalProfiles),
            'serving_temps' => $this->formatBucket($tempCounts, self::SERVING_TEMP_LABELS, $totalProfiles),
            'acidity_levels' => $this->formatBucket($acidityCounts, self::ACIDITY_LABELS, $totalProfiles),
            'milk_preferences' => $this->formatBucket($milkCounts, self::MILK_LABELS, $totalProfiles),
            'top_notes' => $topNotes,
        ];
    }

    /**
     * @param  mixed  $value
     * @param  array<int, string>  $allowed
     */
    private function normalizeChoice(mixed $value, array $allowed): ?string
    {
        if (!is_string($value)) {
            return null;
        }
        $clean = strtolower(trim($value));
        if ($clean === '' || $clean === 'any') {
            return null;
        }

        return in_array($clean, $allowed, true) ? $clean : null;
    }

    /**
     * @param  array<string, int>  $counts
     * @param  array<string, string>  $labels
     * @return array<int, array{id: string, label: string, count: int, percent: int}>
     */
    private function formatBucket(array $counts, array $labels, int $total): array
    {
        arsort($counts);
        $out = [];
        foreach ($counts as $id => $count) {
            $out[] = [
                'id' => $id,
                'label' => $labels[$id] ?? $id,
                'count' => $count,
                'percent' => $total > 0 ? (int) round(($count / $total) * 100) : 0,
            ];
        }

        return $out;
    }
}
