import { test, expect, type Page } from '@playwright/test';
import { firstAvailable } from './helpers';

test.use({ colorScheme: 'light' });

async function gotoHydrated(page: Page, url: string): Promise<void> {
	await page.goto(url);
	await page.waitForLoadState('networkidle');
}

async function computedColor(page: Page, selector: string): Promise<[number, number, number]> {
	return page.locator(selector).first().evaluate((el) => {
		const value = getComputedStyle(el).color;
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

async function computedBg(page: Page, selector: string): Promise<[number, number, number]> {
	return page.locator(selector).first().evaluate((el) => {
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

async function enableDarkMode(page: Page): Promise<void> {
	const toggle = page.getByRole('button', { name: 'Toggle theme' });
	await expect(toggle).toBeVisible();
	for (let i = 0; i < 4; i++) {
		if (await page.locator('html').evaluate((el) => el.classList.contains('dark'))) return;
		await toggle.click();
	}
	await expect(page.locator('html')).toHaveClass(/dark/);
}

test('editor, preview, and detail surfaces are legible in dark mode', async ({ page }) => {
	const id = firstAvailable();

	await gotoHydrated(page, `/math-intro/${id}`);
	await enableDarkMode(page);
	await expect(page.locator('html')).toHaveClass(/dark/);

	await expect(page.locator('[data-testid="detail-header"]')).toBeVisible();
	const [hr, hg, hb] = await computedBg(page, '[data-testid="detail-header"]');
	expect(hr).toBeLessThan(128);
	expect(hg).toBeLessThan(128);
	expect(hb).toBeLessThan(128);

	const editor = page.locator('.cm-content');
	await expect(editor).toBeVisible();

	const [er, eg, eb] = await computedColor(page, '.cm-content');
	expect(er).toBeGreaterThan(128);
	expect(eg).toBeGreaterThan(128);
	expect(eb).toBeGreaterThan(128);

	const [br, bg, bb] = await computedBg(page, '[data-testid="editor-host"]');
	expect(br).toBeLessThan(128);
	expect(bg).toBeLessThan(128);
	expect(bb).toBeLessThan(128);

	await page.getByRole('button', { name: 'Preview' }).click();
	await expect(page.getByRole('button', { name: 'Preview' })).toHaveAttribute(
		'aria-pressed',
		'true'
	);

	const markdownBody = page.locator('[data-testid="answer-pane"] .markdown-body');
	await expect(markdownBody).toBeVisible();
	const [mr, mg, mb] = await computedColor(page, '[data-testid="answer-pane"] .markdown-body');
	expect(mr).toBeGreaterThan(128);
	expect(mg).toBeGreaterThan(128);
	expect(mb).toBeGreaterThan(128);
});
