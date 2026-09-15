import fs from 'node:fs';
import path from 'node:path';

export const fixtureDir = path.resolve('./.e2e-state');

export function readFixtureState(): any {
	const filePath = path.join(fixtureDir, 'math-intro.json');
	return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

export function assignmentStatus(id: number): string {
	const state = readFixtureState();
	const assignment = state.assignments.find((a: any) => a.id === id);
	if (!assignment) throw new Error(`assignment ${id} not found in fixture state`);
	return assignment.status;
}

export function firstAvailable(): number {
	const state = readFixtureState();
	const assignment = state.assignments.find((a: any) => a.status === 'available');
	if (!assignment) throw new Error('no available assignment in fixture state');
	return assignment.id;
}

export function firstLocked(): number {
	const state = readFixtureState();
	const assignment = state.assignments.find((a: any) => a.status === 'locked');
	if (!assignment) throw new Error('no locked assignment in fixture state');
	return assignment.id;
}

export function answerPath(id: number): string {
	const state = readFixtureState();
	const assignment = state.assignments.find((a: any) => a.id === id);
	if (!assignment) throw new Error(`assignment ${id} not found in fixture state`);
	return path.join(assignment.workspace_path, 'answer.md');
}
