import { test, expect } from '@playwright/test';
import { readFixtureState } from './helpers';

test('calendar app appears in launcher and nav', async ({ page }) => {
	await page.goto('/');

	await expect(page.getByRole('heading', { name: 'Apps' })).toBeVisible();

	const card = page.locator('main a[href="/app/calendar"]');
	await expect(card).toHaveCount(1);
	await expect(card).toContainText('Calendar');

	const nav = page.locator('nav');
	await expect(nav.locator('a[href="/app/calendar"]')).toHaveCount(1);
});

test('calendar lists curricula', async ({ page }) => {
	await page.goto('/app/calendar');

	await expect(page.getByRole('heading', { name: 'Calendar' })).toBeVisible();

	await expect(page.locator('a[href="/app/calendar/math1231-algebra"]')).toHaveCount(1);
	await expect(page.locator('a[href="/app/calendar/math1231-algebra"]')).toContainText(
		'MATH1231 Algebra'
	);
});

test('curriculum calendar renders grid, chips and a deadline input', async ({ page }) => {
	await page.goto('/app/calendar/math1231-algebra');

	await expect(page.getByRole('heading', { name: 'MATH1231 Algebra' })).toBeVisible();

	const grid = page.getByTestId('calendar-grid');
	await expect(grid).toBeVisible();

	// A full Sun..Sat header plus day cells for the span of months.
	await expect(grid.locator('[data-date]').first()).toBeVisible();

	// 42 lessons => chips are rendered.
	const chips = grid.getByTestId('lesson-chip');
	expect(await chips.count()).toBeGreaterThan(0);

	const deadlineInput = page.getByTestId('deadline-input');
	await expect(deadlineInput).toBeVisible();
	await expect(deadlineInput).toHaveValue(/\d{4}-\d{2}-\d{2}/);

	// No deadline is stored for math1231-algebra -> preview mode banner.
	await expect(page.getByTestId('no-deadline-banner')).toBeVisible();
	await expect(page.getByTestId('preview-indicator')).toBeVisible();
});

test('changing the deadline updates the preview without saving', async ({ page }) => {
	await page.goto('/app/calendar/math1231-algebra');

	const input = page.getByTestId('deadline-input');
	const before = await input.inputValue();
	const beforeWindow = await page.getByTestId('calendar-window').getAttribute('data-window-end');

	// Pick a different future date.
	const [y, m] = before.split('-').map(Number);
	const month = m === 12 ? 1 : m + 1;
	const year = m === 12 ? y + 1 : y;
	const next = `${year}-${String(month).padStart(2, '0')}-15`;
	await input.fill(next);

	await expect(input).toHaveValue(next);
	await expect(page.getByTestId('preview-indicator')).toBeVisible();
	await expect(page.getByTestId('calendar-window')).toHaveAttribute('data-window-end', next);
	expect(beforeWindow).not.toBe(next);

	// Reset restores the original draft.
	await page.getByRole('heading', { name: 'MATH1231 Algebra' }).click();
	await page.getByTestId('reset-button').click();
	await expect(input).toHaveValue(before);
});

test('apply flow opens a confirmation dialog and commits the deadline', async ({ page }) => {
	await page.goto('/app/calendar/math1231-algebra');

	const today = await page.getByTestId('calendar-window').getAttribute('data-window-start');
	const [y, m, d] = today!.split('-').map(Number);
	const target = new Date(Date.UTC(y, m - 1, d + 21));
	const targetIso = `${target.getUTCFullYear()}-${String(target.getUTCMonth() + 1).padStart(2, '0')}-${String(target.getUTCDate()).padStart(2, '0')}`;

	await page.getByTestId('deadline-input').fill(targetIso);
	// Let the native date input settle (its first click can be consumed while the
	// picker commits), then apply.
	await page.waitForTimeout(400);
	await page.getByTestId('apply-button').click();

	const dialog = page.getByTestId('confirm-dialog');
	await expect(dialog).toBeVisible();
	await expect(dialog).toContainText('MATH1231 Algebra');
	await expect(dialog).toContainText(targetIso);

	await page.getByTestId('confirm-apply').click();

	// Dialog closes and the saved indicator reflects the new deadline.
	await expect(dialog).toBeHidden();
	await expect(page.getByTestId('saved-indicator')).toContainText(targetIso);

	// The CLI was actually invoked: the fixture state now has the deadline.
	await expect
		.poll(() => readFixtureState('math1231-algebra').pace?.deadline)
		.toBe(targetIso);
});
