<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class CustomerTastePreferencesTest extends TestCase
{
    use RefreshDatabase;

    public function test_updating_taste_preferences_preserves_notification_settings(): void
    {
        $user = User::factory()->create();
        $user->customerProfile()->create([
            'taste_preferences' => [
                'notification_preferences' => [
                    'email_notifications' => true,
                    'order_updates' => true,
                ],
                'privacy_settings' => [
                    'share_analytics' => false,
                ],
            ],
        ]);

        Sanctum::actingAs($user);

        $response = $this->putJson('/api/v1/customer/taste-preferences', [
            'taste_profile' => [
                'flavor_families' => ['fruity', 'floral'],
                'flavor_notes' => ['Black Tea', 'Blackberry'],
                'favorite_roast' => 'washed',
                'taste_notes' => 'Black Tea, Blackberry, Fruity, Floral',
            ],
        ]);

        $response->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.taste_preferences.flavor_families', ['fruity', 'floral'])
            ->assertJsonPath('data.taste_preferences.notification_preferences.email_notifications', true)
            ->assertJsonPath('data.taste_preferences.privacy_settings.share_analytics', false);

        $stored = $user->customerProfile()->first()->taste_preferences;
        $this->assertEquals(['fruity', 'floral'], $stored['flavor_families']);
        $this->assertTrue($stored['notification_preferences']['order_updates']);
        $this->assertFalse($stored['privacy_settings']['share_analytics']);
    }
}
