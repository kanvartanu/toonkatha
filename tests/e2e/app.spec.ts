import { expect, test } from '@playwright/test';

test('opens the app', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle('ToonKatha');
  await expect(page.getByTestId('app-root')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'ToonKatha' })).toBeVisible();
});
