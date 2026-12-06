import { test, expect, type Page } from '@playwright/test';
import { firstAvailable } from './helpers';

test.use({ colorScheme: 'light' });

async function gotoHydrated(page: Page, url: string): Promise<void> {
	await page.goto(url);
	await page.waitForLoadState('networkidle');
}

async function computedRgb(page: Page, selector: string): Promise<[number, number, number]> {
	return page.locator(selector).evaluate((el) => {
		const value = getComputedStyle(el).backgroundColor;
		const canvas = document.createElement('canvas');
		canvas.width = 1;
		canvas.height = 1;
		const ctx = canvas.getContext('2d')!;
		ctx.fillStyle = value;
		ctx.fillRect(0, 0, 1, 1);
		const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
		return [r, g, b] as [number, number, number];
	});
}

test('toggle cycles system -> light -> dark -> system on the home page', async ({ page }) => {
	await gotoHydrated(page, '/');

	const html = page.locator('html');
	const toggle = page.getByRole('button', { name: 'Toggle theme' });
	await expect(toggle).toBeVisible();

	await expect(html).not.toHaveClass(/dark/);

	await toggle.click();
	await expect(html).not.toHaveClass(/dark/);

	await toggle.click();
	await expect(html).toHaveClass(/dark/);

	await toggle.click();
	await expect(html).not.toHaveClass(/dark/);
});

test('dark theme persists across reload', async ({ page }) => {
	await gotoHydrated(page, '/');

	const toggle = page.getByRole('button', { name: 'Toggle theme' });
	await toggle.click();
	await toggle.click();
	await expect(page.locator('html')).toHaveClass(/dark/);

	await page.reload();
	await page.waitForLoadState('networkidle');
	await expect(page.locator('html')).toHaveClass(/dark/);
});

test('dark applies on home and assignment detail pages', async ({ page }) => {
	const id = firstAvailable();

	await gotoHydrated(page, '/');
	const toggle = page.getByRole('button', { name: 'Toggle theme' });
	await toggle.click();
	await toggle.click();
	await expect(page.locator('html')).toHaveClass(/dark/);

	await gotoHydrated(page, `/math-intro/${id}`);
	await expect(page.locator('html')).toHaveClass(/dark/);

	const aside = page.locator('aside');
	await expect(aside).toBeVisible();
	const [r, g, b] = await computedRgb(page, 'aside');
	expect(r).toBeLessThan(128);
	expect(g).toBeLessThan(128);
	expect(b).toBeLessThan(128);
});

test('toggle button is present on home and assignment pages', async ({ page }) => {
	const id = firstAvailable();

	await gotoHydrated(page, '/');
	await expect(page.getByRole('button', { name: 'Toggle theme' })).toBeVisible();

	await gotoHydrated(page, `/math-intro/${id}`);
	await expect(page.getByRole('button', { name: 'Toggle theme' })).toBeVisible();
});
