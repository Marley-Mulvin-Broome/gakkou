import { test, expect } from '@playwright/test';

test('launcher lists the assignments app and marks it default', async ({ page }) => {
	await page.goto('/');

	await expect(page.getByRole('heading', { name: 'Apps' })).toBeVisible();

	const card = page.locator('main a[href="/app/assignments"]');
	await expect(card).toHaveCount(1);
	await expect(card).toContainText('Assignments');
	await expect(card.locator('text=default')).toHaveCount(1);

	await card.click();
	await expect(page).toHaveURL(/\/app\/assignments$/);
});

test('nav bar shows the assignments app', async ({ page }) => {
	await page.goto('/');

	const nav = page.locator('nav');
	await expect(nav.locator('a[href="/app/assignments"]')).toHaveCount(1);
	await expect(nav.locator('a[href="/app/assignments"]')).toContainText('Assignments');
});
