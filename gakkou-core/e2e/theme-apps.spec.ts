import { test, expect, type Page } from '@playwright/test';

// All assertions start from a light OS scheme. The core toggle cycles
// system -> light -> dark -> system, so two clicks are enough to force dark.
test.use({ colorScheme: 'light' });

async function gotoHydrated(page: Page, url: string): Promise<void> {
	await page.goto(url);
	await page.waitForLoadState('networkidle');
}

async function enableDark(page: Page): Promise<void> {
	const toggle = page.getByRole('button', { name: 'Toggle theme' });
	await expect(toggle).toBeVisible();
	for (let i = 0; i < 4; i++) {
		if (await page.locator('html').evaluate((el) => el.classList.contains('dark'))) return;
		await toggle.click();
	}
	await expect(page.locator('html')).toHaveClass(/dark/);
}

// Tailwind v4 emits `oklch()`; the canvas resolves it to sRGB for us.
async function bg(page: Page, selector: string): Promise<[number, number, number]> {
	return page
		.locator(selector)
		.first()
		.evaluate((el) => {
			const v = getComputedStyle(el).backgroundColor;
			const c = document.createElement('canvas');
			c.width = 1;
			c.height = 1;
			const ctx = c.getContext('2d')!;
			ctx.fillStyle = v;
			ctx.fillRect(0, 0, 1, 1);
			const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
			return [r, g, b] as [number, number, number];
		});
}

function assertDark(rgb: [number, number, number], label: string): void {
	const [r, g, b] = rgb;
	expect(r, `${label} red channel`).toBeLessThan(128);
	expect(g, `${label} green channel`).toBeLessThan(128);
	expect(b, `${label} blue channel`).toBeLessThan(128);
}

test('assignments app: content card and core sidebar paint dark', async ({ page }) => {
	await gotoHydrated(page, '/app/assignments');
	await enableDark(page);

	// App-owned curriculum card (bg-white -> dark:bg-slate-900).
	assertDark(await bg(page, 'a[href="/app/assignments/math-intro"]'), 'assignments curriculum card');
	// Core Sidebar (aside, bg-white -> dark:bg-slate-900).
	assertDark(await bg(page, 'aside'), 'core sidebar aside');

	await gotoHydrated(page, '/app/assignments/math-intro');
	await enableDark(page);

	// App-owned assignment card (solid bg-white -> dark:bg-slate-900).
	assertDark(
		await bg(page, 'a[href^="/app/assignments/math-intro/"]'),
		'assignment detail card'
	);
	assertDark(await bg(page, 'aside'), 'core sidebar aside (detail)');
});

test('calendar month widget paints dark', async ({ page }) => {
	await gotoHydrated(page, '/');
	await enableDark(page);

	assertDark(
		await bg(page, '[data-testid="calendar-month-widget"]'),
		'calendar-month-widget'
	);
});

test('todo widget paints dark', async ({ page }) => {
	await gotoHydrated(page, '/');
	await enableDark(page);

	assertDark(await bg(page, '[data-testid="todo-widget"]'), 'todo-widget');
});

test('practice session: question card and text input paint dark', async ({ page }) => {
	await gotoHydrated(page, '/curriculum/math1231-calculus/practice/chain-rule');
	await enableDark(page);

	// Text input (bg-white -> dark:bg-slate-800).
	assertDark(await bg(page, 'input[type="text"]'), 'practice text input');
	// QuestionUI card wrapping the input (bg-white -> dark:bg-slate-900).
	assertDark(
		await bg(page, 'div.rounded-xl:has(input[type="text"])'),
		'practice question card'
	);
});

test('lesson graph app panel paints dark', async ({ page }) => {
	await gotoHydrated(page, '/app/lesson-graph');
	await enableDark(page);

	// App-owned curriculum card (bg-white -> dark:bg-slate-900).
	assertDark(
		await bg(page, 'a[href="/app/lesson-graph/math1231-algebra"]'),
		'lesson-graph curriculum card'
	);
});
