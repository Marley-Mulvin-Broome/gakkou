import { test, expect } from '@playwright/test';

test('curriculum page shows pace, statuses, and sidebar', async ({ page }) => {
	await page.goto('/math-intro');

	await expect(page.getByText(/^Due /)).toBeVisible();
	await expect(page.getByText(/lessons\/day/)).toBeVisible();
	await expect(page.getByText(/On track|Behind schedule/)).toBeVisible();

	await expect(page.getByRole('heading', { name: 'Completed' })).toBeVisible();
	const completed = page.locator('main a[href="/math-intro/1"]');
	await expect(completed).toContainText('Score 100/100');

	const inProgress = page.locator('main a[href="/math-intro/2"]');
	await expect(inProgress).toContainText('In progress');

	await expect(page.getByText('Available', { exact: true }).first()).toBeVisible();

	await expect(page.getByRole('heading', { name: 'Locked' })).toBeVisible();

	const aside = page.locator('aside');
	await expect(aside).toContainText('Drill 1: Set Notation');
	await expect(aside).toContainText('Drill 2: Set Operations');
});
