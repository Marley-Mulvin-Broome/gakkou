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

export default async function globalSetup(): Promise<void> {
	fs.rmSync(FIXTURE, { recursive: true, force: true });
	fs.cpSync(REAL_STATE, FIXTURE, { recursive: true });

	const fixtureRoot = FIXTURE;
	const entries = fs.readdirSync(fixtureRoot);
	for (const entry of entries) {
		if (!entry.endsWith('.json')) continue;
		const filePath = path.join(fixtureRoot, entry);
		let text = fs.readFileSync(filePath, 'utf8');
		text = text.replaceAll('/home/debu/gakkou/state', FIXTURE);
		fs.writeFileSync(filePath, text, 'utf8');
	}

	await runPython(['assignment-complete', '--id', 'math-intro', '--assignment', '1', '--score', '100/100']);
	await runPython(['assignment-start', '--id', 'math-intro', '--assignment', '2']);

	fs.writeFileSync(
		path.join(FIXTURE, 'empty-fixture.json'),
		JSON.stringify(
			{
				id: 'empty-fixture',
				name: 'Empty Fixture Course',
				lessons: [{ id: 1, title: 'L1', status: 'completed' }],
				assignments: []
			},
			null,
			2
		),
		'utf8'
	);
}
