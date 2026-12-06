import { test, expect } from '@playwright/test';
import { deletePracticeState } from './helpers';

// MATH1231 Calculus Module 1 — multivariable differentiation. The practice
// module list must expose all four authored modules in teaching order.
const CURRICULUM = 'math1231-calculus';
const PRACTICE_URL = `/curriculum/${CURRICULUM}/practice`;

test.beforeEach(() => {
	deletePracticeState(CURRICULUM);
});

test('practice list shows all four Module 1 modules in teaching order', async ({ page }) => {
	await page.goto(PRACTICE_URL);

	await expect(page.getByRole('heading', { name: 'Practice' })).toBeVisible();

	const headings = page.locator('h2');
	await expect(headings).toHaveText([
		'Partial Derivatives',
		'Tangent Planes & Error Estimates',
		'Chain Rule Drill',
		'Milestone 1 Revision'
	]);
});
