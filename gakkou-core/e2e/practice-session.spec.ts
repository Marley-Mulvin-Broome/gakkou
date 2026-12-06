import { test, expect } from '@playwright/test';
import { deletePracticeState } from './helpers';

// Guided, one-question-at-a-time practice session with instant per-question
// feedback and a final summary. Uses the Chain Rule Drill module (5 questions).
const CURRICULUM = 'math1231-calculus';
const MODULE = 'chain-rule';
const MODULE_URL = `/curriculum/${CURRICULUM}/practice/${MODULE}`;

test.beforeEach(() => {
	deletePracticeState(CURRICULUM);
});

test('shows one question at a time with instant feedback and a final summary', async ({ page }) => {
	await page.goto(MODULE_URL);

	const check = page.getByRole('button', { name: 'Check answer' });
	const next = page.getByRole('button', { name: 'Next' });
	const finish = page.getByRole('button', { name: 'Finish' });

	// Exactly one question counter and one input are visible at a time.
	await expect(page.getByText('Question 1 of 5')).toBeVisible();
	await expect(page.locator('input[type="text"]')).toHaveCount(1);
	await expect(check).toBeDisabled();

	// Answer Q1 (incorrect) → Check shows feedback and enables Next. Retry the
	// fill until Check enables, so a pre-hydration fill (lost to the reset) never
	// causes a flake.
	await expect(async () => {
		await page.locator('input[type="text"]').fill('x');
		await expect(check).toBeEnabled({ timeout: 500 });
	}).toPass({ timeout: 10_000 });
	await check.click();

	await expect(page.getByText('Incorrect').first()).toBeVisible();
	await expect(page.getByText('Solution:')).toBeVisible();
	await expect(next).toBeVisible();
	await expect(page.locator('input[type="text"]')).toBeDisabled();

	// Next advances to Q2 and resets feedback.
	await next.click();
	await expect(page.getByText('Question 2 of 5')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Check answer' })).toBeDisabled();
	await expect(page.getByText('Solution:')).toHaveCount(0);

	// Walk through the remaining questions by checking each (incorrect) answer.
	for (let i = 2; i <= 5; i++) {
		await expect(page.getByText(`Question ${i} of 5`)).toBeVisible();
		const checkBtn = page.getByRole('button', { name: 'Check answer' });
		await expect(async () => {
			await page.locator('input[type="text"]').fill('x');
			await expect(checkBtn).toBeEnabled({ timeout: 500 });
		}).toPass({ timeout: 10_000 });
		await checkBtn.click();
		await expect(page.getByText('Incorrect').first()).toBeVisible();

		if (i < 5) {
			await next.click();
		}
	}

	// The last question reveals Finish, which records the run and shows a summary.
	await expect(finish).toBeVisible();
	await finish.click();

	await expect(page.getByText(/Score:/)).toBeVisible();
	await expect(page.getByText('Session complete')).toBeVisible();
	await expect(page.getByRole('link', { name: 'Try again' })).toBeVisible();
});
