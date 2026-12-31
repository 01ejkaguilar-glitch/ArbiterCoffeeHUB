<?php

namespace Database\Seeders;

use App\Models\Product;
use App\Models\Category;
use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;

class ProductSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        // Check if we already have products to avoid duplicates
        if (Product::count() > 0) {
            $this->command->info('Products already exist. Skipping product seeding.');
            return;
        }

        // Map categories by canonical name
        $categoriesByName = Category::pluck('id', 'name');
        $defaultCategoryId = $categoriesByName->first();

        if (!$defaultCategoryId) {
            $this->command->error('No categories found. Please run category seeders first.');
            return;
        }

        $catId = fn (string $name): int => (int) ($categoriesByName->get($name) ?? $defaultCategoryId);

        // Authentic Arbiter Coffee Shop menu (PHP pricing, zero artificial syrups)
        $sampleProducts = [
            // Specialty Coffee
            [
                'category_id' => $catId('Worldwide Specialty Coffee'),
                'name' => 'Flask Drip Coffee',
                'description' => '300ml bottled cold drip coffee base with milk, brewed 7+ hours in a Japanese Cold Drip tower.',
                'price' => 130.00,
                'stock_quantity' => 50,
                'is_available' => true,
                'brewing_method' => 'Japanese Cold Drip',
                'recommended_water_temp' => null,
                'recommended_brew_time' => 420,
                'coffee_to_water_ratio' => '1:10',
                'grind_size' => 'Medium-Coarse',
            ],
            [
                'category_id' => $catId('Worldwide Specialty Coffee'),
                'name' => 'Manual Pour Over',
                'description' => 'Hand-brewed single-origin specialty coffee (Hot or Iced). Zero artificial flavorings or syrups.',
                'price' => 130.00,
                'stock_quantity' => 50,
                'is_available' => true,
                'brewing_method' => 'Pour Over',
                'recommended_water_temp' => 92.0,
                'recommended_brew_time' => 3,
                'coffee_to_water_ratio' => '1:16',
                'grind_size' => 'Medium-Fine',
                'customization_options' => ['temperature' => ['Hot', 'Iced']],
            ],
            [
                'category_id' => $catId('Worldwide Specialty Coffee'),
                'name' => 'Build Over Ice',
                'description' => 'Best Seller — Espresso layered over ice and homemade milk. Available in 12oz (₱125) and 16oz (₱140).',
                'price' => 125.00,
                'stock_quantity' => 80,
                'is_available' => true,
                'is_best_seller' => true,
                'brewing_method' => 'Espresso Machine',
                'recommended_water_temp' => 93.0,
                'recommended_brew_time' => 28,
                'coffee_to_water_ratio' => '1:2',
                'grind_size' => 'Fine',
                'customization_options' => ['size' => [['label' => '12oz', 'price' => 125], ['label' => '16oz', 'price' => 140]]],
            ],
            [
                'category_id' => $catId('Worldwide Specialty Coffee'),
                'name' => 'Onyx',
                'description' => 'Signature Build Over Ice infused with activated charcoal. 12oz (₱130) or 16oz (₱150).',
                'price' => 130.00,
                'stock_quantity' => 60,
                'is_available' => true,
                'brewing_method' => 'Espresso Machine',
                'customization_options' => ['size' => [['label' => '12oz', 'price' => 130], ['label' => '16oz', 'price' => 150]]],
            ],
            [
                'category_id' => $catId('Worldwide Specialty Coffee'),
                'name' => 'Long Black',
                'description' => 'Double espresso shot pulled over pure water (Hot 5oz or Iced 12oz).',
                'price' => 80.00,
                'stock_quantity' => 80,
                'is_available' => true,
                'brewing_method' => 'Espresso Machine',
                'customization_options' => ['temperature' => ['Hot (5oz)', 'Iced (12oz)']],
            ],

            // Signature Beverages
            [
                'category_id' => $catId('Global Signature Beverages'),
                'name' => 'Iced Matcha Latte',
                'description' => 'Best Seller — Ceremonial-grade matcha green tea with milk. 12oz (₱125) or 16oz (₱140).',
                'price' => 125.00,
                'stock_quantity' => 60,
                'is_available' => true,
                'is_best_seller' => true,
                'brewing_method' => 'Whisk',
                'recommended_water_temp' => 80.0,
                'recommended_brew_time' => 1,
                'customization_options' => ['size' => [['label' => '12oz', 'price' => 125], ['label' => '16oz', 'price' => 140]]],
            ],
            [
                'category_id' => $catId('Global Signature Beverages'),
                'name' => 'Indigo',
                'description' => 'Best Seller — Refreshing 16oz butterfly pea tea with grass jelly.',
                'price' => 140.00,
                'stock_quantity' => 50,
                'is_available' => true,
                'is_best_seller' => true,
                'brewing_method' => 'Infused Tea',
            ],
            [
                'category_id' => $catId('Global Signature Beverages'),
                'name' => 'Milosaur',
                'description' => 'Rich iced malt chocolate drink (16oz). Add ₱10 vanilla ice cream to upgrade to Milo Godzilla.',
                'price' => 140.00,
                'stock_quantity' => 50,
                'is_available' => true,
                'customization_options' => ['add_ons' => [['label' => 'Vanilla Ice Cream (Milo Godzilla)', 'price_delta' => 10]]],
            ],

            // Japanese Snacks (Starters)
            [
                'category_id' => $catId('Japanese Snacks'),
                'name' => 'Ham & Cheese Fries',
                'description' => 'Best Seller — Starter: air-fried fries topped with cheddar, Japanese mayo, and seaweed.',
                'price' => 90.00,
                'stock_quantity' => 50,
                'is_available' => true,
                'is_best_seller' => true,
            ],
            [
                'category_id' => $catId('Japanese Snacks'),
                'name' => 'Kamaboko',
                'description' => 'Best Seller — Starter: deep-fried fish cakes with Takoyaki dressings. Choice of Diced or Sphere.',
                'price' => 110.00,
                'stock_quantity' => 45,
                'is_available' => true,
                'is_best_seller' => true,
                'customization_options' => ['style' => ['Diced', 'Sphere']],
            ],
            [
                'category_id' => $catId('Japanese Snacks'),
                'name' => 'Gyoza',
                'description' => 'Starter: steam-fried dumplings filled with minced pork, chicken, and vegetables.',
                'price' => 110.00,
                'stock_quantity' => 45,
                'is_available' => true,
            ],
            [
                'category_id' => $catId('Japanese Snacks'),
                'name' => 'Edamame',
                'description' => 'Starter: lightly salted steamed soybean pods.',
                'price' => 65.00,
                'stock_quantity' => 45,
                'is_available' => true,
            ],

            // Japanese Rice Bowls
            [
                'category_id' => $catId('Japanese Rice Bowls'),
                'name' => 'Gyudon',
                'description' => 'Best Seller — Savory rice bowl topped with simmered beef and onion.',
                'price' => 240.00,
                'stock_quantity' => 40,
                'is_available' => true,
                'is_best_seller' => true,
            ],
            [
                'category_id' => $catId('Japanese Rice Bowls'),
                'name' => 'Karaagedon',
                'description' => 'Best Seller — Crispy Japanese fried chicken over steamed rice.',
                'price' => 230.00,
                'stock_quantity' => 40,
                'is_available' => true,
                'is_best_seller' => true,
            ],
            [
                'category_id' => $catId('Japanese Rice Bowls'),
                'name' => 'Teriyaki Chicken',
                'description' => 'Rice bowl with grilled chicken and house teriyaki sauce.',
                'price' => 210.00,
                'stock_quantity' => 40,
                'is_available' => true,
            ],

            // Japanese Noodles
            [
                'category_id' => $catId('Japanese Noodles'),
                'name' => 'Spicy Tantanmen',
                'description' => 'Best Seller — Ramen noodles in rich peanut sesame broth with minced meat and ramen egg.',
                'price' => 220.00,
                'stock_quantity' => 35,
                'is_available' => true,
                'is_best_seller' => true,
            ],
            [
                'category_id' => $catId('Japanese Noodles'),
                'name' => 'Tempura Udon',
                'description' => 'Thick udon noodles in savory dashi broth with shrimp tempura.',
                'price' => 160.00,
                'stock_quantity' => 35,
                'is_available' => true,
            ],

            // Combo Set
            [
                'category_id' => $catId('Japanese Combo Set'),
                'name' => 'Combo Set Add-On',
                'description' => 'Upgrade any ala carte Rice Bowl or Noodle with Miso Soup and a 12oz selected infused drink.',
                'price' => 145.00,
                'stock_quantity' => 100,
                'is_available' => true,
            ],

            // Japanese Desserts
            [
                'category_id' => $catId('Japanese Desserts'),
                'name' => 'Tiramisu',
                'description' => 'Homemade specialty-coffee tiramisu dessert.',
                'price' => 160.00,
                'stock_quantity' => 25,
                'is_available' => true,
            ],
            [
                'category_id' => $catId('Japanese Desserts'),
                'name' => 'Arbiter Cookies',
                'description' => 'House-baked matcha white chocolate cookie.',
                'price' => 25.00,
                'stock_quantity' => 60,
                'is_available' => true,
            ],
        ];

        // Create products
        $createdCount = 0;
        foreach ($sampleProducts as $productData) {
            try {
                Product::create($productData);
                $createdCount++;
            } catch (\Exception $e) {
                $this->command->error("Failed to create product {$productData['name']}: " . $e->getMessage());
            }
        }

        $this->command->info("Successfully created {$createdCount} sample products.");
    }
}
