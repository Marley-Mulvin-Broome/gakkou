import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { promises as fsp } from 'node:fs';
import path from 'node:path';

// Regression test: `listCurricula` must ignore plan input files (which only carry
// a `lessons` array) and only return real curricula (which have string `id`+`name`).

const fixtureRoot = path.resolve('./.unit-state');

beforeAll(async () => {
	await fsp.rm(fixtureRoot, { recursive: true, force: true });
	await fsp.mkdir(fixtureRoot, { recursive: true });
	// Plan input file (no id/name) — must be ignored.
	await fsp.writeFile(
		path.join(fixtureRoot, 'some-plan.json'),
		JSON.stringify({ lessons: [{ id: 1, title: 'A', status: 'pending' }] })
	);
	// Plan input file that DOES carry id/name — still must be ignored.
	await fsp.writeFile(
		path.join(fixtureRoot, 'real-plan.json'),
		JSON.stringify({ id: 'real', name: 'Real Curriculum', lessons: [] })
	);
	// Real curriculum — must be listed.
	await fsp.writeFile(
		path.join(fixtureRoot, 'real.json'),
		JSON.stringify({
			id: 'real',
			name: 'Real Curriculum',
			lessons: [{ id: 1, title: 'A', status: 'completed' }],
			assignments: []
		})
	);
	// Malformed file — ignored.
	await fsp.writeFile(path.join(fixtureRoot, 'broken.json'), '{ not json');
	// curriculum.py presence is required by resolveStateRoot().
	await fsp.writeFile(path.join(fixtureRoot, 'curriculum.py'), '# stub');
});

afterAll(async () => {
	vi.unstubAllEnvs();
	await fsp.rm(fixtureRoot, { recursive: true, force: true });
});

describe('listCurricula', () => {
	it('excludes plan files without id/name and includes real curricula', async () => {
		vi.stubEnv('CURRICULUM_STATE_ROOT', fixtureRoot);
		vi.resetModules(); // STATE_ROOT resolved at import time
		const mod = await import('./state');
		const curricula = await mod.listCurricula();
		const ids = curricula.map((c) => c.id);
		expect(ids).toContain('real');
		expect(ids).not.toContain('some-plan');
		expect(ids).not.toContain('broken');
		expect(curricula).toHaveLength(1);
	});
});
