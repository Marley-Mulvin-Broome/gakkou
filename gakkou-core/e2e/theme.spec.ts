import { test, expect, type Page } from '@playwright/test';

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

test('toggle cycles system -> light -> dark -> system', async ({ page }) => {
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

test('toggle button is visible on the dashboard and practice list', async ({ page }) => {
	await gotoHydrated(page, '/');
	await expect(page.getByRole('button', { name: 'Toggle theme' })).toBeVisible();

	await gotoHydrated(page, '/curriculum/math1231-calculus/practice');
	await expect(page.getByRole('button', { name: 'Toggle theme' })).toBeVisible();
});

test('dark mode actually paints the nav dark', async ({ page }) => {
	await gotoHydrated(page, '/');

	const toggle = page.getByRole('button', { name: 'Toggle theme' });
	await toggle.click();
	await toggle.click();
	await expect(page.locator('html')).toHaveClass(/dark/);

	const nav = page.locator('nav');
	await expect(nav).toBeVisible();
	const [r, g, b] = await computedRgb(page, 'nav');
	expect(r).toBeLessThan(128);
	expect(g).toBeLessThan(128);
	expect(b).toBeLessThan(128);
});
