// Practice state — read/write mastery state for a curriculum.
//
// Reads go straight to `state/<curriculum-id>.practice.json` via node:fs (this
// mirrors how state.ts reads curriculum JSON). Writes go exclusively through
// `curriculum.py practice-record` / `practice-reset`, preserving the invariant
// that the CLI is the single writer (app-system-spec.md §5.2 / §6).

import { promises as fsp } from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { STATE_ROOT } from './state';
import type { PracticeState } from '../practice/questionTypes';

const execFileAsync = promisify(execFile);

export interface CliResult {
	ok: boolean;
	stdout: string;
	stderr: string;
}

const ID_RE = /^[a-z0-9-]+$/;

function practiceFilePath(curriculumId: string): string {
	if (!ID_RE.test(curriculumId)) {
		throw new Error(`invalid curriculum id: ${curriculumId}`);
	}
	return path.join(STATE_ROOT, `${curriculumId}.practice.json`);
}

/**
 * Read a curriculum's practice state. Returns null when the file is absent.
 */
export async function readPracticeState(curriculumId: string): Promise<PracticeState | null> {
	const filePath = practiceFilePath(curriculumId);
	try {
		const raw = await fsp.readFile(filePath, 'utf8');
		return JSON.parse(raw) as PracticeState;
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
		throw error;
	}
}

async function runCli(args: string[]): Promise<CliResult> {
	const fullArgs = [`${STATE_ROOT}/curriculum.py`, ...args];
	try {
		const { stdout, stderr } = await execFileAsync('python3', fullArgs);
		return { ok: true, stdout, stderr };
	} catch (error) {
		const e = error as { stdout?: string; stderr?: string; message?: string };
		return { ok: false, stdout: e.stdout ?? '', stderr: e.stderr || e.message || 'execFile failed' };
	}
}

/**
 * Record a practice run result via `curriculum.py practice-record`.
 */
export async function recordPracticeRun(
	curriculumId: string,
	moduleId: string,
	score: string,
	questionType?: string
): Promise<CliResult> {
	const args = ['practice-record', '--id', curriculumId, '--module', moduleId, '--score', score];
	if (questionType) {
		args.push('--question-type', questionType);
	}
	return runCli(args);
}

/**
 * Reset a module's practice state via `curriculum.py practice-reset`.
 */
export async function resetPractice(curriculumId: string, moduleId: string): Promise<CliResult> {
	return runCli(['practice-reset', '--id', curriculumId, '--module', moduleId]);
}
