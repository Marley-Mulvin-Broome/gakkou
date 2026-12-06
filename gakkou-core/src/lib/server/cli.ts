import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { STATE_ROOT } from './state';

const execFileAsync = promisify(execFile);

export interface CliResult {
	ok: boolean;
	stdout: string;
	stderr: string;
}

export async function startAssignment(
	curriculumId: string,
	assignmentId: number
): Promise<{ ok: boolean; stdout: string; stderr: string }> {
	const args = [`${STATE_ROOT}/curriculum.py`, 'assignment-start', '--id', curriculumId, '--assignment', String(assignmentId)];
	try {
		const { stdout, stderr } = await execFileAsync('python3', args);
		return { ok: true, stdout, stderr };
	} catch (error) {
		const e = error as { stdout?: string; stderr?: string; message?: string };
		return { ok: false, stdout: e.stdout ?? '', stderr: e.stderr || e.message || 'execFile failed' };
	}
}

export async function completeAssignment(
	curriculumId: string,
	assignmentId: number,
	score?: string
): Promise<{ ok: boolean; stdout: string; stderr: string }> {
	const args = [`${STATE_ROOT}/curriculum.py`, 'assignment-complete', '--id', curriculumId, '--assignment', String(assignmentId)];
	if (typeof score === 'string' && score.length > 0) {
		args.push('--score', score);
	}
	try {
		const { stdout, stderr } = await execFileAsync('python3', args);
		return { ok: true, stdout, stderr };
	} catch (error) {
		const e = error as { stdout?: string; stderr?: string; message?: string };
		return { ok: false, stdout: e.stdout ?? '', stderr: e.stderr || e.message || 'execFile failed' };
	}
}

export async function setPaceDeadline(
	curriculumId: string,
	deadline: string
): Promise<{ ok: boolean; stdout: string; stderr: string }> {
	const args = [`${STATE_ROOT}/curriculum.py`, 'pace', '--id', curriculumId, '--set-deadline', deadline];
	try {
		const { stdout, stderr } = await execFileAsync('python3', args);
		return { ok: true, stdout, stderr };
	} catch (error) {
		const e = error as { stdout?: string; stderr?: string; message?: string };
		return { ok: false, stdout: e.stdout ?? '', stderr: e.stderr || e.message || 'execFile failed' };
	}
}