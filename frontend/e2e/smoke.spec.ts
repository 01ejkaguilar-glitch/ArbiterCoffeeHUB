import { expect, test } from '@playwright/test';

test.describe('Arbiter Coffee Shop smoke tests', () => {
  test('renders home page with live open/closed badge and navigation', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/Arbiter Coffee Shop/i);
    await expect(page.getByRole('link', { name: /Explore the Menu/i })).toBeVisible();
    await expect(page.getByText(/Open now|Closed/i).first()).toBeVisible();
  });

  test('displays Bongabong address, operating hours, and Google Map on Visit Us', async ({ page }) => {
    await page.goto('/visit');
    await expect(page.getByText(/Behind House, 146 Bagong Bayan 2/i)).toBeVisible();
    await expect(page.getByText(/Monday/i)).toBeVisible();
    await expect(page.getByText(/Closed/i).first()).toBeVisible();
    await expect(page.locator('iframe[title*="Google Maps"]')).toBeVisible();
  });

  test('validates contact form fields client-side before sending', async ({ page }) => {
    await page.goto('/contact');
    await page.getByRole('button', { name: /Send Message/i }).click();
    await expect(page.getByText(/Name must be at least 2 characters/i)).toBeVisible();
  });

  test('renders login page and 404 fallback', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByRole('heading', { name: /Welcome back/i })).toBeVisible();

    await page.goto('/non-existent-route');
    await expect(page.getByText(/404/)).toBeVisible();
  });

  test('serves PWA manifest with Arbiter brand theme color', async ({ request }) => {
    const res = await request.get('/manifest.webmanifest');
    expect(res.ok()).toBeTruthy();
    const manifest = await res.json();
    expect(manifest.name).toBe('Arbiter Coffee Shop');
    expect(manifest.theme_color).toBe('#006837');
  });
});
