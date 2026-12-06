import { test, expect, type Page } from '@playwright/test';
import { firstAvailable } from './helpers';

async function gotoHydrated(page: Page, url: string): Promise<void> {
	await page.goto(url);
	await page.waitForLoadState('networkidle');
}

test('toggle collapses and restores the sidebar on an assignment page', async ({ page }) => {
	const id = firstAvailable();
	await gotoHydrated(page, `/math-intro/${id}`);

	await expect(page.locator('aside')).toBeVisible();
	const toggle = page.getByRole('button', { name: 'Toggle sidebar' });
	await expect(toggle).toBeVisible();

	await toggle.click();
	await expect(page.locator('aside')).toHaveCount(0);
	await expect(toggle).toBeVisible();

	await toggle.click();
	await expect(page.locator('aside')).toBeVisible();
});

test('no toggle button and always-visible sidebar on the home page', async ({ page }) => {
	await gotoHydrated(page, '/');

	await expect(page.locator('aside')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Toggle sidebar' })).toHaveCount(0);
});

test('collapsed state persists across reloads', async ({ page }) => {
	const id = firstAvailable();
	await gotoHydrated(page, `/math-intro/${id}`);

	const toggle = page.getByRole('button', { name: 'Toggle sidebar' });
	await expect(toggle).toBeVisible();
	await toggle.click();
	await expect(page.locator('aside')).toHaveCount(0);

	await page.reload();
	await page.waitForLoadState('networkidle');
	await expect(toggle).toBeVisible();
	await expect(page.locator('aside')).toHaveCount(0);

	await toggle.click();
	await expect(page.locator('aside')).toBeVisible();
});

test('sidebar stays visible when navigating from an assignment to the curriculum page', async ({
	page
}) => {
	const id = firstAvailable();
	await gotoHydrated(page, `/math-intro/${id}`);

	const toggle = page.getByRole('button', { name: 'Toggle sidebar' });
	await expect(toggle).toBeVisible();
	await toggle.click();
	await expect(page.locator('aside')).toHaveCount(0);

	await gotoHydrated(page, '/math-intro');
	await expect(page.locator('aside')).toBeVisible();
});
