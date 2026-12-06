import { test, expect } from '@playwright/test';
import { firstAvailable, firstLocked } from './helpers';

test('/app/assignments lists curricula including math-intro', async ({ page }) => {
	await page.goto('/app/assignments');

	await expect(page.getByRole('heading', { name: 'Curricula' })).toBeVisible();

	// The card is the `<a>` that contains an `<h2>` heading (the sidebar link has
	// the same href but no heading, so scope to the card's heading).
	const card = page.locator('main a[href="/app/assignments/math-intro"]').filter({ has: page.getByRole('heading', { name: 'Intro to Calculus & Linear Algebra' }) });
	await expect(card).toHaveCount(1);
	await expect(card).toContainText('Assignments');
});

test('/app/assignments/math-intro shows assignments with status badges', async ({ page }) => {
	await page.goto('/app/assignments/math-intro');

	// Assignment 1 is completed, assignment 2 in progress (seeded in global-setup).
	await expect(page.getByRole('heading', { name: 'Completed' })).toBeVisible();
	await expect(page.getByText('In progress', { exact: true }).first()).toBeVisible();
	await expect(page.getByText('Locked', { exact: true }).first()).toBeVisible();
});

test('a locked assignment cannot be marked done', async ({ page }) => {
	const id = firstLocked();
	await page.goto(`/app/assignments/math-intro/${id}`);

	await expect(page.getByText('Locked', { exact: true })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Start assignment' })).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'Mark done' })).toHaveCount(0);
});

test('an available assignment can be opened and shows prompt + editor', async ({ page }) => {
	const id = firstAvailable();
	await page.goto(`/app/assignments/math-intro/${id}`);

	await expect(page.locator('h1').first()).toBeVisible();
	await expect(page.getByRole('button', { name: 'Start assignment' })).toBeVisible();
	await expect(page.getByRole('button', { name: 'My answer' })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Assignment', exact: true })).toBeVisible();

	// The prompt renders (markdown + LaTeX); the CodeMirror editor is present.
	await expect(page.locator('.cm-content').first()).toBeVisible();
});
