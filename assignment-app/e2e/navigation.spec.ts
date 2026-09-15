import { test, expect } from '@playwright/test';
import { firstAvailable } from './helpers';

test('404 pages and sidebar presence', async ({ page }) => {
	await page.goto('/nope');
	await expect(page.getByText('404', { exact: false })).toBeVisible();

	await page.goto('/math-intro/999');
	await expect(page.getByText('404', { exact: false })).toBeVisible();

	await page.goto('/math-intro');
	await expect(page.locator('aside')).toBeVisible();

	const id = firstAvailable();
	await page.goto(`/math-intro/${id}`);
	await expect(page.locator('aside')).toBeVisible();
});
