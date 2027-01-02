<?php

namespace App\Services;

use App\Http\Middleware\CacheResponse;
use App\Models\SystemConfig;

class CompanyGuideService
{
    public const CONFIG_KEY = 'company_guide';

    /**
     * Canonical Arbiter Coffee Shop handbook defaults.
     *
     * @return array{
     *     quick_reminders: array<int, array{label: string, text: string}>,
     *     sop_rules: array<int, array{num: int, title: string, points: array<int, string>}>,
     *     role_handbook: array{
     *         title: string,
     *         location: string,
     *         summary: string,
     *         responsibilities: array<int, string>,
     *         requirements: array<int, string>
     *     }
     * }
     */
    public function defaults(): array
    {
        return [
            'quick_reminders' => [
                ['label' => 'Pre-Shift Check', 'text' => 'Confirm unavailable items for the day & new quarterly offerings before assisting guests.'],
                ['label' => 'Water Refill', 'text' => 'Available before 4:00 PM — call for refill before emptying the last bottle.'],
                ['label' => 'Homemade Milk', 'text' => 'Strictly inspect leftover milk before serving; unused milk expires after 24 hours.'],
                ['label' => 'Ice Cream PAR', 'text' => 'Request vanilla ice cream replenishment as soon as only 1 tub remains in the freezer.'],
                ['label' => 'Discounts Policy', 'text' => 'Only Senior Citizen (20%) and PWD (20%) discounts are accepted. No other discounts.'],
                ['label' => 'Order Slip Rule', 'text' => 'Order slips are NOT official receipts. Request an Official Invoice from management if needed.'],
            ],
            'sop_rules' => [
                [
                    'num' => 1,
                    'title' => 'Barista & Coffee Shop Culture',
                    'points' => [
                        'Service with a confident SMILE — an unsmiling barista is not acceptable at Arbiter Coffee Shop.',
                        'Greet every customer you encounter and say thank you to every guest leaving the shop.',
                        'Know the meaning, origins, and history of Arbiter Coffee Shop.',
                    ],
                ],
                [
                    'num' => 2,
                    'title' => 'Punctuality & Attendance',
                    'points' => [
                        'All team members must arrive on time according to their posted work schedule.',
                        'Report immediately to the HQ Group if you cannot arrive on time.',
                        'Punch in biometrics and complete your time records regularly.',
                        'Submit any schedule-change requests at least one week before the date.',
                    ],
                ],
                [
                    'num' => 3,
                    'title' => 'Hygiene & Sanitation',
                    'points' => [
                        'Always stay well-groomed with clean, tidy hair, nails, and fresh uniform.',
                        'Wash and sanitize hands every time you enter the bar or prepare beverages and food.',
                    ],
                ],
                [
                    'num' => 4,
                    'title' => 'Guest Focus & Noise Control',
                    'points' => [
                        'Avoid loud team conversations while guests are inside.',
                        'Stay attentive, welcoming, and focused on entertaining and serving customers.',
                    ],
                ],
                [
                    'num' => 5,
                    'title' => 'Customer Feedback & Incident Reporting',
                    'points' => [
                        'Report all customer complaints and compliments to management.',
                        'Flag any shop issues or unusual activities promptly.',
                    ],
                ],
                [
                    'num' => 6,
                    'title' => 'Arbiter Coffee & Japanese Foods',
                    'points' => [
                        'Know the concept, menu items, and recipes thoroughly to guide customer orders.',
                        'Follow the proper service sequence at all times.',
                        'Check unavailable items for the day and new quarterly offerings before assisting guests.',
                    ],
                ],
                [
                    'num' => 7,
                    'title' => 'Regular & General Cleaning Schedules',
                    'points' => [
                        'Toilet cleanliness is strictly monitored throughout operations for customer convenience.',
                        'Thoroughly complete all assigned daily and weekly cleaning zones.',
                        'Track bar towel refill storage and used-towel disposal areas.',
                        'Follow proper garbage disposal and bag replacement procedures at every closing.',
                    ],
                ],
                [
                    'num' => 8,
                    'title' => 'Bar Refills & Stock Inventory',
                    'points' => [
                        'Report coffee bean supply levels and daily lineup regularly in HQ.',
                        'Complete daily stock monitoring and monthly inventory to prevent shortages.',
                        'Know your PAR stock levels for both regular and peak seasons.',
                        'Water refills are available before 4:00 PM — call before emptying the last bottle.',
                        'Inspect leftover homemade milk strictly before next-day service; use only within 24 hours.',
                        'Request vanilla ice cream when only 1 tub remains in the freezer.',
                        'Follow up on restock requests until management confirms the order was placed.',
                    ],
                ],
                [
                    'num' => 9,
                    'title' => 'Handle with Care',
                    'points' => [
                        'Handle all tools, glassware, and equipment gently — specialty gear is limited and difficult to replace.',
                    ],
                ],
                [
                    'num' => 10,
                    'title' => 'Billing the Customers',
                    'points' => [
                        'Double-check all charges twice once orders are served.',
                        'Coordinate with the assigned barista cashier before billing out a table.',
                        'ORDER SLIPS are not to be issued as receipts — request an Official Invoice from management if a customer insists.',
                        'Apply Senior Citizen and PWD discounts properly; no other discounts are accepted.',
                        'Always thank guests with a smile as they leave.',
                    ],
                ],
                [
                    'num' => 11,
                    'title' => 'Confidentiality',
                    'points' => [
                        'Never disclose confidential company information — including materials, recipes, financial data, or internal documents — to outside parties.',
                    ],
                ],
            ],
            'role_handbook' => [
                'title' => 'Barista — Arbiter Coffee Shop',
                'location' => 'Bagong Bayan 2, Bongabong, Oriental Mindoro',
                'summary' => 'We are looking for an engaging, courteous barista passionate about food and beverage preparation and specialty coffee education. You will greet guests, share our Origin of the Day, prepare handcrafted drinks and Japanese-inspired fare, maintain a spotless bar, and grow alongside an energetic team.',
                'responsibilities' => [
                    'Welcome customers, introduce the Origin of the Day and new items, answer questions, and handle orders and billing.',
                    'Prepare Japanese Snacks (Starters), rice bowls, noodles, and baked goods; grind, brew, and serve specialty coffee and tea.',
                    'Package food and beverages cleanly for take-out and delivery.',
                    'Sell coffee and infused beverages while educating guests on brewing methods, natural notes, and origins.',
                    'Clean and restock work and dining areas, empty trash, and sanitize tools and equipment.',
                    'Continuously learn brewing methods, blends, food preparation, and presentation techniques.',
                    'Track inventory and replenish display cases, tables, and behind-the-counter stock.',
                    'Collaborate as part of a fun, high-energy team.',
                    'Adhere strictly to food safety regulations and quality controls.',
                ],
                'requirements' => [
                    'High school diploma or equivalent.',
                    'Experience in food & beverage preparation or customer service preferred.',
                    'Willingness to train and continuously learn about food and specialty coffee.',
                    'Exceptional listening and communication skills.',
                    'Ability to walk, bend, and stand for extended periods.',
                    'Availability for peak hours, early mornings, evenings, weekends, and holidays.',
                    'Polite, positive, and engaging personality.',
                    'Strong commitment to customer satisfaction and service excellence.',
                    'Team player who thrives in a fast-paced environment.',
                ],
            ],
        ];
    }

    /**
     * @param  array<string, mixed>  $input
     * @return array<string, mixed>
     */
    public function normalize(array $input): array
    {
        $defaults = $this->defaults();

        $reminders = [];
        $rawReminders = isset($input['quick_reminders']) && is_array($input['quick_reminders'])
            ? $input['quick_reminders']
            : $defaults['quick_reminders'];

        foreach ($rawReminders as $item) {
            if (!is_array($item)) {
                continue;
            }
            $label = trim((string) ($item['label'] ?? ''));
            $text = trim((string) ($item['text'] ?? ''));
            if ($label !== '' && $text !== '') {
                $reminders[] = ['label' => $label, 'text' => $text];
            }
        }

        $rules = [];
        $rawRules = isset($input['sop_rules']) && is_array($input['sop_rules'])
            ? $input['sop_rules']
            : $defaults['sop_rules'];

        foreach ($rawRules as $rule) {
            if (!is_array($rule)) {
                continue;
            }
            $title = trim((string) ($rule['title'] ?? ''));
            $rawPoints = isset($rule['points']) && is_array($rule['points']) ? $rule['points'] : [];
            $points = [];
            foreach ($rawPoints as $pt) {
                $trimmed = trim((string) $pt);
                if ($trimmed !== '') {
                    $points[] = $trimmed;
                }
            }
            if ($title !== '' && $points !== []) {
                $rules[] = [
                    'num' => count($rules) + 1,
                    'title' => $title,
                    'points' => $points,
                ];
            }
        }

        if ($rules === []) {
            $rules = $defaults['sop_rules'];
        }

        $rawHandbook = isset($input['role_handbook']) && is_array($input['role_handbook'])
            ? $input['role_handbook']
            : $defaults['role_handbook'];

        $responsibilities = $this->normalizeStringList($rawHandbook['responsibilities'] ?? $defaults['role_handbook']['responsibilities']);
        $requirements = $this->normalizeStringList($rawHandbook['requirements'] ?? $defaults['role_handbook']['requirements']);

        $handbookTitle = trim((string) ($rawHandbook['title'] ?? ''));
        $handbookLocation = trim((string) ($rawHandbook['location'] ?? ''));
        $handbookSummary = trim((string) ($rawHandbook['summary'] ?? ''));

        return [
            'quick_reminders' => $reminders,
            'sop_rules' => $rules,
            'role_handbook' => [
                'title' => $handbookTitle !== '' ? $handbookTitle : $defaults['role_handbook']['title'],
                'location' => $handbookLocation !== '' ? $handbookLocation : $defaults['role_handbook']['location'],
                'summary' => $handbookSummary !== '' ? $handbookSummary : $defaults['role_handbook']['summary'],
                'responsibilities' => $responsibilities,
                'requirements' => $requirements,
            ],
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function getGuide(): array
    {
        $row = null;
        try {
            $row = SystemConfig::where('key', self::CONFIG_KEY)->first();
        } catch (\Throwable) {
            $row = null;
        }

        if (!$row) {
            return array_merge($this->defaults(), ['updated_at' => null]);
        }

        $raw = $row->value;
        if (is_string($raw) && $raw !== '') {
            $decoded = json_decode($raw, true);
            $raw = is_array($decoded) ? $decoded : null;
        }

        if (!is_array($raw)) {
            return array_merge($this->defaults(), ['updated_at' => null]);
        }

        return array_merge($this->normalize($raw), [
            'updated_at' => $row->updated_at?->toIso8601String(),
        ]);
    }

    /**
     * @param  array<string, mixed>  $input
     * @return array<string, mixed>
     */
    public function saveGuide(array $input): array
    {
        $normalized = $this->normalize($input);

        SystemConfig::setValue(
            self::CONFIG_KEY,
            $normalized,
            'json',
            'Company Guide, Daily Shift Quick Reminders, Bar SOPs, and Barista Role Handbook'
        );

        CacheResponse::invalidate();

        return $this->getGuide();
    }

    /**
     * @param  mixed  $items
     * @return array<int, string>
     */
    private function normalizeStringList(mixed $items): array
    {
        if (!is_array($items)) {
            return [];
        }

        $out = [];
        foreach ($items as $item) {
            $trimmed = trim((string) $item);
            if ($trimmed !== '') {
                $out[] = $trimmed;
            }
        }

        return $out;
    }
}
