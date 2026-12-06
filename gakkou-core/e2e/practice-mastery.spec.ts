import { test, expect } from '@playwright/test';
import { readPracticeState, deletePracticeState } from './helpers';

const CURRICULUM = 'math1231-calculus';
const MODULE = 'chain-rule';
const PRACTICE_URL = `/curriculum/${CURRICULUM}/practice`;
const MODULE_URL = `${PRACTICE_URL}/${MODULE}`;

test.beforeEach(() => {
	// Start every practice test from a clean (no mastery) state.
	deletePracticeState(CURRICULUM);
});

test('practice list shows Chain Rule Drill as not started', async ({ page }) => {
	await page.goto(PRACTICE_URL);

	await expect(page.getByRole('heading', { name: 'Practice' })).toBeVisible();
	// The curriculum now has four modules, so scope to the Chain Rule Drill card
	// rather than matching every "Not started" badge.
	const chainRule = page.locator('a', { hasText: 'Chain Rule Drill' });
	await expect(chainRule).toBeVisible();
	await expect(chainRule.getByText('Not started')).toBeVisible();
});

test('module session renders one question at a time with custom preview component', async ({
	page
}) => {
	await page.goto(MODULE_URL);

	await expect(page.getByRole('heading', { name: 'Chain Rule Drill' })).toBeVisible();
	await expect(page.getByText(/5 questions/)).toBeVisible();

	// One question is shown at a time.
	await expect(page.getByText('Question 1 of 5')).toBeVisible();

	// The custom random-derivative component renders a preview placeholder.
	await expect(page.getByText('Type an expression to preview it…').first()).toBeVisible();

	// Exactly one answer input, and Check is disabled until it is answered.
	await expect(page.locator('input[type="text"]')).toHaveCount(1);
	await expect(page.getByRole('button', { name: 'Check answer' })).toBeDisabled();
});

test('an imperfect run resets streak and records practicing state', async ({ page }) => {
	// We do NOT know the random-derivative answer at test time, so we
	// deliberately answer every question incorrectly. That exercises the real
	// check → next → finish → record path deterministically (streak stays 0,
	// status becomes "practicing", attempts increments). The mastery *rule*
	// (perfect runs → streak → mastered) is covered in practice-state-cli.spec.ts.
	await page.goto(MODULE_URL);

	const check = page.getByRole('button', { name: 'Check answer' });
	const next = page.getByRole('button', { name: 'Next' });
	const finish = page.getByRole('button', { name: 'Finish' });

	for (let i = 1; i <= 5; i++) {
		// Wait for hydration: filling before Svelte hydrates would be lost to the
		// hydration reset, so retry the fill until Check flips to enabled.
		await expect(page.getByText(`Question ${i} of 5`)).toBeVisible();
		await expect(check).toBeDisabled();

		// An incorrect answer ("x") is always available and never correct here.
		await expect(async () => {
			await page.locator('input[type="text"]').fill('x');
			await expect(check).toBeEnabled({ timeout: 500 });
		}).toPass({ timeout: 10_000 });

		await check.click();

		// Instant feedback: incorrect + a solution.
		await expect(page.getByText('Incorrect').first()).toBeVisible();
		await expect(page.getByText('Solution:')).toBeVisible();

		if (i < 5) {
			await expect(next).toBeVisible();
			await next.click();
		}
	}

	// On the last question, Finish reveals the summary (and records the run).
	await expect(finish).toBeVisible();
	await finish.click();

	// A score block is shown.
	await expect(page.getByText(/Score:/)).toBeVisible();
	await expect(page.getByText(/Incorrect/).first()).toBeVisible();

	// The practice state file now exists and reflects an imperfect run.
	const state = readPracticeState(CURRICULUM);
	const module = state.modules[MODULE];
	expect(module).toBeDefined();
	expect(module.status).toBe('practicing');
	expect(module.streak).toBe(0);
	expect(module.attempts).toBe(1);
});
