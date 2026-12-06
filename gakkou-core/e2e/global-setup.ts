import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const FIXTURE = path.resolve('./.e2e-state');
const REAL_STATE = path.resolve('../state');

function runPython(args: string[]): Promise<void> {
	return new Promise((resolve, reject) => {
		execFile('python3', [`${FIXTURE}/curriculum.py`, ...args], (error, stdout, stderr) => {
			if (error) {
				reject(new Error(`python3 ${args.join(' ')} failed: ${stderr || error.message}`));
				return;
			}
			resolve();
		});
	});
}

function isoOffsetDays(days: number): string {
	const now = new Date();
	const shifted = new Date(
		Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + days)
	);
	return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, '0')}-${String(
		shifted.getUTCDate()
	).padStart(2, '0')}`;
}

/**
 * Deterministic deadline seeding for the calendar aggregate e2e tests.
 *
 * The real `math-intro` pace deadline is a fixed past date, but the tests run at
 * the real wall-clock "today", so "overdue" would only hold for a while. We
 * rewrite the fixture JSON directly (NOT via `curriculum.py pace`, which rejects
 * past/today dates) to pin `math-intro` to today-5 and guarantee it still has at
 * least one incomplete lesson, so the overdue banner is always exercised.
 *
 * Similarly `comp4920-w1` is pinned to today+5 so the due-soon banner is stable.
 */
function seedCalendarDeadlines(): void {
	const overdue = JSON.parse(fs.readFileSync(path.join(FIXTURE, 'math-intro.json'), 'utf8'));
	overdue.pace = { ...(overdue.pace ?? {}), type: 'deadline', deadline: isoOffsetDays(-5) };
	if (Array.isArray(overdue.lessons)) {
		const incomplete = overdue.lessons.find((lesson: any) => lesson.status !== 'completed');
		if (!incomplete && overdue.lessons.length > 0) {
			// Force the last lesson back to in_progress so remaining > 0.
			overdue.lessons[overdue.lessons.length - 1].status = 'in_progress';
		}
	}
	fs.writeFileSync(
		path.join(FIXTURE, 'math-intro.json'),
		JSON.stringify(overdue, null, 2),
		'utf8'
	);

	const dueSoonPath = path.join(FIXTURE, 'comp4920-w1.json');
	if (fs.existsSync(dueSoonPath)) {
		const dueSoon = JSON.parse(fs.readFileSync(dueSoonPath, 'utf8'));
		if (dueSoon.pace) {
			dueSoon.pace = { ...dueSoon.pace, type: 'deadline', deadline: isoOffsetDays(5) };
			fs.writeFileSync(dueSoonPath, JSON.stringify(dueSoon, null, 2), 'utf8');
		}
	}
}

export default async function globalSetup(): Promise<void> {
	fs.rmSync(FIXTURE, { recursive: true, force: true });
	fs.cpSync(REAL_STATE, FIXTURE, { recursive: true });

	// Rewrite absolute paths that point at the real state dir to the fixture,
	// so workspace_path / any other embedded paths resolve under the fixture.
	const entries = fs.readdirSync(FIXTURE);
	for (const entry of entries) {
		if (!entry.endsWith('.json')) continue;
		const filePath = path.join(FIXTURE, entry);
		let text = fs.readFileSync(filePath, 'utf8');
		text = text.replaceAll('/home/debu/gakkou/state', FIXTURE);
		fs.writeFileSync(filePath, text, 'utf8');
	}

	// Practice tests must start from a clean slate: drop any practice state that
	// was copied out of the real state dir (there normally is none).
	for (const entry of fs.readdirSync(FIXTURE)) {
		if (entry.endsWith('.practice.json')) {
			fs.rmSync(path.join(FIXTURE, entry), { force: true });
		}
	}

	// Known seed state for the migrated assignments app: complete assignment 1,
	// start assignment 2 (mirrors assignment-app's global-setup).
	await runPython(['assignment-complete', '--id', 'math-intro', '--assignment', '1', '--score', '100/100']);
	await runPython(['assignment-start', '--id', 'math-intro', '--assignment', '2']);

	// Pin calendar deadlines relative to the real "today" so the aggregate
	// banners are deterministic (see seedCalendarDeadlines).
	seedCalendarDeadlines();
}
