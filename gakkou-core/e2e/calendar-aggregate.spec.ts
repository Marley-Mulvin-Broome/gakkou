import { test, expect } from '@playwright/test';

test('calendar root shows aggregate calendar and banners', async ({ page }) => {
	await page.goto('/app/calendar');

	await expect(page.getByRole('heading', { name: 'Calendar' })).toBeVisible();
	await expect(page.getByTestId('aggregate-summary')).toBeVisible();

	// Aggregate calendar window + grid render (there are scheduled curricula).
	await expect(page.getByTestId('aggregate-calendar')).toBeVisible();
	await expect(page.getByTestId('calendar-grid')).toBeVisible();
	await expect(page.getByTestId('calendar-grid').locator('[data-date]').first()).toBeVisible();

	// math-intro is seeded overdue in global-setup -> overdue banner is deterministic.
	await expect(page.getByTestId('overdue-banner')).toBeVisible();
	await expect(page.getByTestId('overdue-banner')).toContainText('Intro to Calculus & Linear Algebra');

	// math1231-calculus has no deadline -> no-deadline banner.
	await expect(page.getByTestId('no-deadline-banner')).toBeVisible();
	await expect(page.getByTestId('no-deadline-banner')).toContainText('MATH1231 Calculus');

	// comp4920-w1 is seeded to today+5 -> due-soon banner.
	await expect(page.getByTestId('due-soon-banner')).toBeVisible();
});

test('calendar root still lists per-curriculum links', async ({ page }) => {
	await page.goto('/app/calendar');

	const algebra = page.locator('a[href="/app/calendar/math1231-algebra"]');
	await expect(algebra).toHaveCount(1);
	await expect(algebra).toContainText('MATH1231 Algebra');

	const intro = page.locator('a[href="/app/calendar/math-intro"]');
	await expect(intro).toHaveCount(1);
	await expect(intro).toContainText('Intro to Calculus & Linear Algebra');

	// Deadline labels are shown per curriculum.
	await expect(page.getByText('No deadline', { exact: true }).first()).toBeVisible();
});

test('overdue curriculum items are not placed on the aggregate grid', async ({ page }) => {
	await page.goto('/app/calendar');

	await expect(page.getByTestId('aggregate-calendar')).toBeVisible();
	// Chips from the overdue math-intro curriculum must not appear on the grid.
	const introChips = page
		.getByTestId('calendar-grid')
		.locator('[data-testid="lesson-chip"][data-curriculum-id="math-intro"]');
	await expect(introChips).toHaveCount(0);
});
