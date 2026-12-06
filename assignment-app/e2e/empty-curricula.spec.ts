import { test, expect } from '@playwright/test';

test('home page hides empty curricula in collapsed details', async ({ page }) => {
	await page.goto('/');
	await expect(page.locator('main').getByText('Intro to Calculus & Linear Algebra')).toBeVisible();

	const summary = page.locator('main summary', { hasText: /No assignments \(\d+\)/ });
	await expect(summary).toBeVisible();

	await expect(page.locator('main').getByText('Empty Fixture Course')).not.toBeVisible();

	await summary.click();
	await expect(page.locator('main').getByText('Empty Fixture Course')).toBeVisible();
});

test('sidebar hides empty curricula in collapsed details', async ({ page }) => {
	await page.goto('/math-intro');

	const aside = page.locator('aside');
	const summary = aside.locator('summary', { hasText: /No assignments \(\d+\)/ });
	await expect(summary).toBeVisible();
	await expect(aside.getByText('Empty Fixture Course')).not.toBeVisible();

	await summary.click();
	await expect(aside.getByText('Empty Fixture Course')).toBeVisible();
});
