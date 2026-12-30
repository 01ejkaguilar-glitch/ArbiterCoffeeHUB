<?php

namespace Database\Seeders;

use App\Models\Category;
use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;

class CategorySeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        $categories = [
            [
                'name' => 'Worldwide Specialty Coffee',
                'description' => 'Single-origin espresso, pour-over, and 7-hour cold drip coffees with zero artificial syrups',
                'image_url' => '/assets/categories/specialty-coffee.jpg',
                'sort_order' => 1,
                'is_active' => true,
            ],
            [
                'name' => 'Global Signature Beverages',
                'description' => 'Matcha, infused teas, mocktails, and creative house drinks',
                'image_url' => '/assets/categories/signature-beverages.jpg',
                'sort_order' => 2,
                'is_active' => true,
            ],
            [
                'name' => 'Japanese Snacks',
                'description' => 'Starters — air fries, tempura, kamaboko, gyoza, edamame, and miso soup',
                'image_url' => '/assets/categories/starters.jpg',
                'sort_order' => 3,
                'is_active' => true,
            ],
            [
                'name' => 'Japanese Rice Bowls',
                'description' => 'Hearty Japanese donburi selections — upgradeable to a Combo Set (+₱145)',
                'image_url' => '/assets/categories/rice-bowls.jpg',
                'sort_order' => 4,
                'is_active' => true,
            ],
            [
                'name' => 'Japanese Noodles',
                'description' => 'Ramen and udon bowls — upgradeable to a Combo Set (+₱145)',
                'image_url' => '/assets/categories/noodles.jpg',
                'sort_order' => 5,
                'is_active' => true,
            ],
            [
                'name' => 'Japanese Combo Set',
                'description' => 'Add ₱145 to any Rice Bowl or Noodle for Miso Soup and a 12oz selected infused drink',
                'image_url' => '/assets/categories/combo-sets.jpg',
                'sort_order' => 6,
                'is_active' => true,
            ],
            [
                'name' => 'Japanese Desserts',
                'description' => 'Homemade pastries, cakes, sundaes, and Arbiter cookies',
                'image_url' => '/assets/categories/desserts.jpg',
                'sort_order' => 7,
                'is_active' => true,
            ],
        ];

        foreach ($categories as $category) {
            Category::firstOrCreate(['name' => $category['name']], $category);
            $this->command->info("Category '{$category['name']}' ready.");
        }

        $this->command->info('All categories created successfully!');
    }
}
