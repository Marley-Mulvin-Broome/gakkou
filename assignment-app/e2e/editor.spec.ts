import fs from 'node:fs';
import { test, expect } from '@playwright/test';
import { firstAvailable, answerPath } from './helpers';

const TEXT = 'Answer with $x^2 + 1$ math and **bold claim**';

test('editor saves, persists, previews, and toggles', async ({ page }) => {
	const id = firstAvailable();
	const path = answerPath(id);

	await page.goto(`/math-intro/${id}`);

	const editor = page.locator('.cm-content');
	await editor.click();
	await page.keyboard.type(TEXT);

	await expect(page.getByText('Saved', { exact: true })).toBeVisible({ timeout: 5000 });

	expect(fs.existsSync(path)).toBe(true);
	expect(fs.readFileSync(path, 'utf8')).toContain('x^2 + 1');

	await page.reload();
	await expect(editor).toContainText('x^2 + 1');

	const previewButton = page.getByRole('button', { name: 'Preview' });
	await previewButton.click();
	await expect(previewButton).toHaveAttribute('aria-pressed', 'true');

	const editorPane = page.locator('div.flex-1.min-h-0.overflow-auto');
	await expect(editorPane.locator('.katex')).toHaveCount(1);
	await expect(editorPane.locator('strong')).toContainText('bold claim');

	await previewButton.click();
	await expect(previewButton).toHaveAttribute('aria-pressed', 'false');

	await editor.click();
	await page.keyboard.press('Control+Shift+P');
	await expect(previewButton).toHaveAttribute('aria-pressed', 'true');

	if (fs.existsSync(path)) fs.rmSync(path);
});
