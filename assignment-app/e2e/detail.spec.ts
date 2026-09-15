import { test, expect } from '@playwright/test';
import { firstAvailable, firstLocked } from './helpers';

test('available assignment detail', async ({ page }) => {
	const id = firstAvailable();
	await page.goto(`/math-intro/${id}`);

	await expect(page.locator('h1').first()).toBeVisible();
	await expect(page.getByRole('button', { name: 'My answer' })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Assignment', exact: true })).toBeVisible();

	await expect(page.locator('.katex').first()).toBeVisible();
	expect(await page.locator('.katex').count()).toBeGreaterThan(5);

	await expect(page.getByRole('button', { name: 'Start assignment' })).toBeVisible();
	await expect(page.getByText(/^status:/)).toBeVisible();
});

test('locked assignment detail', async ({ page }) => {
	const id = firstLocked();
	await page.goto(`/math-intro/${id}`);

	await expect(page.getByText('Locked', { exact: true })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Start assignment' })).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'Mark done' })).toHaveCount(0);
});
