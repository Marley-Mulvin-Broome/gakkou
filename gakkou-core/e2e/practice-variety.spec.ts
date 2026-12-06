import { test, expect, type Page } from '@playwright/test';
import { deletePracticeState } from './helpers';

// Intra-run variety and run-to-run divergence for the practice session.
//
// The `closure` module draws 6 questions alternating set-membership and
// closure-property. Each type dedupes within a run via `state.used`, and the
// run seed selects a deterministic, distinct sequence. These tests prove that
// through the real app: no repeated question in a run, a fixed `?run=` seed is
// reproducible, and a different seed yields a different run.
const CURRICULUM = 'math1231-algebra';
const MODULE = 'closure';
const MODULE_URL = `/curriculum/${CURRICULUM}/practice/${MODULE}`;
const TOTAL = 6;

test.beforeEach(() => {
	deletePracticeState(CURRICULUM);
});

// A question's identity is its rendered card content: the prompt plus the
// option texts. The raw prompt alone is NOT unique — closure-property prompts
// are generic ("Which of the following sets is closed under addition?") and
// repeat across the run — so the options are part of the identity. `.prose`
// matches exactly the prompt block and the option spans (and never the
// "Question i of 6" counter or the action button), scoping the read to the
// question card rather than the whole page.
async function questionCardText(page: Page): Promise<string> {
	const parts = await page.locator('main .prose').allInnerTexts();
	return parts.map((p) => p.trim()).filter(Boolean).join('\n');
}

// Walk all `TOTAL` questions of a fixed run, capturing each card's identity
// BEFORE answering, and answering via the first multiple-choice radio so the
// session can advance. Returns the 6 captured identities in order.
async function readRun(page: Page, runSeed: number): Promise<string[]> {
	await page.goto(`${MODULE_URL}?run=${runSeed}`);

	const check = page.getByRole('button', { name: 'Check answer' });
	const next = page.getByRole('button', { name: 'Next' });
	const radios = page.locator('input[type="radio"]');

	const prompts: string[] = [];
	for (let i = 1; i <= TOTAL; i++) {
		await expect(page.getByText(`Question ${i} of ${TOTAL}`)).toBeVisible();
		prompts.push(await questionCardText(page));

		// Hydration-retry idiom (see practice-session.spec.ts): a selection made
		// before Svelte hydrates is lost, so retry until Check flips enabled.
		await expect(async () => {
			await radios.first().check({ timeout: 1000 });
			await expect(check).toBeEnabled({ timeout: 500 });
		}).toPass({ timeout: 10_000 });

		await check.click();
		await expect(page.getByText(/Correct|Incorrect/).first()).toBeVisible();

		if (i < TOTAL) {
			await next.click();
		}
	}
	return prompts;
}

test('a run contains no repeated question', async ({ page }) => {
	const prompts = await readRun(page, 12345);
	expect(prompts).toHaveLength(TOTAL);
	expect(new Set(prompts).size).toBe(TOTAL);
});

test('reloading the same ?run= seed reproduces the same sequence', async ({ page }) => {
	const first = await readRun(page, 12345);
	await page.goto('about:blank');
	const second = await readRun(page, 12345);
	expect(second[0]).toBe(first[0]);
	expect(second).toEqual(first);
});

test('a different seed yields a different sequence', async ({ page }) => {
	const a = await readRun(page, 12345);
	await page.goto('about:blank');
	const b = await readRun(page, 99999);
	expect(a).toHaveLength(TOTAL);
	expect(b).toHaveLength(TOTAL);
	expect(a).not.toEqual(b);
});

test('Try again links to a fresh run seed', async ({ page }) => {
	await readRun(page, 12345);

	// The walk ends on the last question with feedback shown; Finish records the
	// run and reveals the summary (see practice-session.spec.ts).
	await page.getByRole('button', { name: 'Finish' }).click();
	await expect(page.getByText('Session complete')).toBeVisible();

	const tryAgain = page.getByRole('link', { name: 'Try again' });
	await expect(tryAgain).toBeVisible();
	const href = await tryAgain.getAttribute('href');
	expect(href).toContain('?run=');
	const nextRun = new URL(href!, 'http://localhost').searchParams.get('run');
	expect(nextRun).not.toBe('12345');
});
