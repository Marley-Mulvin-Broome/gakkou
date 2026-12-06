import { test, expect } from '@playwright/test';
import { deletePracticeState } from './helpers';

// MATH1231 Algebra Module 1 — vector-space foundations. The practice module
// list must expose all four authored modules in teaching order, and opening the
// closure module must render an answerable multiple-choice question.
const CURRICULUM = 'math1231-algebra';
const PRACTICE_URL = `/curriculum/${CURRICULUM}/practice`;

test.beforeEach(() => {
	deletePracticeState(CURRICULUM);
});

test('practice list shows all four Module 1 modules in teaching order', async ({ page }) => {
	await page.goto(PRACTICE_URL);

	await expect(page.getByRole('heading', { name: 'Practice' })).toBeVisible();

	const headings = page.locator('h2');
	await expect(headings).toHaveText([
		'Closure',
		'Axioms & Standard Spaces',
		'Subspaces',
		'Milestone 1 Revision'
	]);
});

test('opening the closure module renders an answerable question with Check answer', async ({
	page
}) => {
	await page.goto(`${PRACTICE_URL}/closure`);

	await expect(page.getByRole('heading', { name: 'Closure' })).toBeVisible();
	await expect(page.getByText(/6 questions/)).toBeVisible();
	await expect(page.getByText('Question 1 of 6')).toBeVisible();

	// The closure module draws set-membership / closure-property questions, both
	// rendered as multiple-choice radio options.
	const radios = page.locator('input[type="radio"]');
	await expect(radios).toHaveCount(4);

	// Check is disabled until an option is selected.
	const check = page.getByRole('button', { name: 'Check answer' });
	await expect(check).toBeDisabled();

	// Retry the selection until hydration attaches the handler.
	await expect(async () => {
		await radios.first().check({ timeout: 1000 });
		await expect(check).toBeEnabled({ timeout: 500 });
	}).toPass({ timeout: 10_000 });

	await check.click();
	await expect(page.getByText(/Correct|Incorrect/).first()).toBeVisible();
});
