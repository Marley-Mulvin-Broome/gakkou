import fs from 'node:fs';
import path from 'node:path';
import { test, expect } from '@playwright/test';
import { readFixtureState, firstAvailable, firstLocked, assignmentStatus } from './helpers';

function assignmentById(id: number): any {
	const state = readFixtureState();
	const assignment = state.assignments.find((a: any) => a.id === id);
	if (!assignment) throw new Error(`assignment ${id} not found`);
	return assignment;
}

function readmePath(id: number): string {
	return path.join(assignmentById(id).workspace_path, 'README.md');
}

test('start then complete an assignment, and locked guard', async ({ page }) => {
	const state = readFixtureState();
	const target = state.assignments.find(
		(a: any) => a.status === 'available' && a.id !== 1 && a.id !== 2
	);
	expect(target, 'no available assignment other than 1 or 2').toBeTruthy();
	const id = target.id;

	await page.goto(`/math-intro/${id}`);
	await page.getByRole('button', { name: 'Start assignment' }).click();
	await expect(page.getByRole('button', { name: 'Mark done' })).toBeVisible({ timeout: 5000 });

	expect(assignmentStatus(id)).toBe('in_progress');
	const startedReadme = fs.readFileSync(readmePath(id), 'utf8');
	expect(startedReadme).toContain('status: in_progress');

	const scoreInput = page.locator('input[name="score"]');
	await scoreInput.fill('85/100');
	await page.getByRole('button', { name: 'Mark done' }).click();

	await expect(page.getByText('Completed', { exact: true })).toBeVisible({ timeout: 5000 });
	await expect(page.getByText('Score 85/100', { exact: true })).toBeVisible({ timeout: 5000 });

	const completed = assignmentById(id);
	expect(completed.status).toBe('completed');
	expect(completed.score).toBe('85/100');
	expect(completed.completed_at).toBeTruthy();

	const doneReadme = fs.readFileSync(readmePath(id), 'utf8');
	expect(doneReadme).toContain('status: completed');
	expect(doneReadme).toContain('score: 85/100');

	const lockedId = firstLocked();
	const res = await page.request.post(`/math-intro/${lockedId}`, {
		headers: { Accept: 'text/html' },
		form: { _action: 'start' }
	});
	expect(res.status()).toBe(403);
});
