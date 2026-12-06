import { test, expect } from '@playwright/test';
import { deletePracticeState } from './helpers';

const CURRICULUM = 'math1231-calculus';
const MODULE = 'chain-rule';

test.beforeEach(() => {
	// Start from a clean (no mastery) state so the badge is deterministic.
	deletePracticeState(CURRICULUM);
});

test('practice widget links to the curriculum and its module', async ({ page }) => {
	await page.goto('/');

	const widget = page.getByTestId('practice-widget');
	await expect(widget).toBeVisible();

	// The curriculum card links to the practice module list. Several curricula
	// now have practice modules (algebra is listed before calculus), so select
	// the Calculus card by name rather than relying on position.
	const curriculum = widget
		.getByTestId('practice-curriculum')
		.filter({ hasText: 'MATH1231 Calculus' });
	await expect(curriculum).toBeVisible();
	await expect(curriculum.getByRole('link', { name: 'MATH1231 Calculus' })).toHaveAttribute(
		'href',
		`/curriculum/${CURRICULUM}/practice`
	);

	// The module row shows the Chain Rule Drill module with a "Not started" badge
	// and links to the session. The curriculum now lists several modules, so
	// select by title instead of relying on position.
	const module = widget.getByTestId('practice-module').filter({ hasText: 'Chain Rule Drill' });
	await expect(module).toBeVisible();
	await expect(module.getByTestId('practice-badge')).toHaveText('Not started');

	const link = module.getByTestId('practice-link');
	await expect(link).toHaveAttribute('href', `/curriculum/${CURRICULUM}/practice/${MODULE}`);
});

test('clicking a practice module link opens the session', async ({ page }) => {
	await page.goto('/');

	const link = page
		.getByTestId('practice-widget')
		.getByTestId('practice-module')
		.filter({ hasText: 'Chain Rule Drill' })
		.getByTestId('practice-link');

	await expect(async () => {
		await link.click({ timeout: 1000 });
		await expect(page).toHaveURL(new RegExp(`/curriculum/${CURRICULUM}/practice/${MODULE}$`), {
			timeout: 500
		});
	}).toPass({ timeout: 10_000 });

	// The session renders the module heading and the custom preview placeholder.
	await expect(page.getByRole('heading', { name: 'Chain Rule Drill' })).toBeVisible();
	await expect(page.getByText('Type an expression to preview it…').first()).toBeVisible();
});
