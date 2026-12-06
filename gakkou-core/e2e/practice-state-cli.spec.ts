import { test, expect } from '@playwright/test';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fixtureDir, readPracticeState, deletePracticeState } from './helpers';

const execFileAsync = promisify(execFile);

const CURRICULUM = 'math1231-calculus';
const MODULE = 'chain-rule';

function cli(args: string[]): Promise<{ stdout: string; stderr: string }> {
	return execFileAsync('python3', [`${fixtureDir}/curriculum.py`, ...args]);
}

async function record(score: string): Promise<void> {
	await cli(['practice-record', '--id', CURRICULUM, '--module', MODULE, '--score', score]);
}

test.beforeEach(() => {
	deletePracticeState(CURRICULUM);
});

test('practice-record with a perfect score increments streak', async () => {
	await record('5/5');

	const state = readPracticeState(CURRICULUM);
	const module = state.modules[MODULE];
	expect(module.status).toBe('practicing');
	expect(module.streak).toBe(1);
	expect(module.attempts).toBe(1);
	expect(module.masteryThreshold).toBe(3);
});

test('three perfect runs reach mastered', async () => {
	await record('5/5');
	await record('5/5');

	let module = readPracticeState(CURRICULUM).modules[MODULE];
	expect(module.streak).toBe(2);
	expect(module.status).toBe('practicing');

	await record('5/5');

	module = readPracticeState(CURRICULUM).modules[MODULE];
	expect(module.streak).toBe(3);
	expect(module.status).toBe('mastered');
	expect(module.bestStreak).toBe(3);
	expect(module.attempts).toBe(3);
});

test('an imperfect run resets streak', async () => {
	await record('5/5');
	await record('5/5');
	expect(readPracticeState(CURRICULUM).modules[MODULE].streak).toBe(2);

	await record('1/5');

	const module = readPracticeState(CURRICULUM).modules[MODULE];
	expect(module.streak).toBe(0);
	expect(module.status).toBe('practicing');
	expect(module.bestStreak).toBe(2);
	expect(module.attempts).toBe(3);
});

test('practice-status reports the module and practice-reset clears it', async () => {
	await record('5/5');

	const status = await cli(['practice-status', '--id', CURRICULUM]);
	expect(status.stdout).toContain(MODULE);
	expect(status.stdout).toContain('streak 1/3');

	await cli(['practice-reset', '--id', CURRICULUM, '--module', MODULE]);

	const state = readPracticeState(CURRICULUM);
	expect(state.modules[MODULE]).toBeUndefined();
});
