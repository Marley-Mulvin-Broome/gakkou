import { test, expect } from '@playwright/test';

test('home page lists curricula with progress', async ({ page }) => {
	await page.goto('/');
	await expect(page.getByRole('heading', { name: 'Curricula' })).toBeVisible();
	await expect(page.locator('main').getByText('Intro to Calculus & Linear Algebra')).toBeVisible();

	const card = page.locator('main a[href="/math-intro"]');
	await expect(card).toHaveCount(1);
	await expect(card).toContainText('Lessons');
	await expect(card).toContainText('Assignments');

	await expect(card.locator('[class*="bg-indigo-500"]')).toHaveCount(2);

	await card.click();
	await expect(page).toHaveURL(/\/math-intro$/);
});
