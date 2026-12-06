import { promises as fsp } from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';

async function exists(p: string): Promise<boolean> {
	try {
		await fsp.access(p);
		return true;
	} catch {
		return false;
	}
}

async function resolveStateRoot(): Promise<string> {
	if (process.env.CURRICULUM_STATE_ROOT) {
		const override = path.resolve(process.env.CURRICULUM_STATE_ROOT);
		if (!(await exists(path.join(override, 'curriculum.py')))) {
			throw new Error(`CURRICULUM_STATE_ROOT does not contain curriculum.py: ${override}`);
		}
		return override;
	}
	const candidateOne = path.resolve(process.cwd(), '../state');
	if (await exists(path.join(candidateOne, 'curriculum.py'))) {
		return candidateOne;
	}
	const candidateTwo = path.resolve(process.cwd(), 'state');
	if (await exists(path.join(candidateTwo, 'curriculum.py'))) {
		return candidateTwo;
	}
	throw new Error('state root not found');
}

function _safeJoin(root: string, target: string): string {
	const result = path.resolve(root, target);
	if (result !== root && !result.startsWith(root + path.sep)) {
		throw new Error('path traversal');
	}
	return result;
}

export const STATE_ROOT: string = await resolveStateRoot();

export interface CurriculumSummary {
	id: string;
	name: string;
	lessonsCompleted: number;
	lessonsTotal: number;
	assignmentsCompleted: number;
	assignmentsTotal: number;
}

export async function listCurricula(): Promise<CurriculumSummary[]> {
	const entries = await fsp.readdir(STATE_ROOT);
	const summaries: CurriculumSummary[] = [];
	for (const entry of entries) {
		if (!entry.endsWith('.json')) continue;
		// Plan input files (e.g. `comp3121-plan.json`) describe a curriculum's
		// lessons before they are materialised. Some carry `id`/`name` too, so
		// they must be excluded by name rather than by the presence of fields.
		if (entry === 'plan.json' || entry.endsWith('-plan.json')) continue;
		const filePath = _safeJoin(STATE_ROOT, entry);
		let data: {
			id?: unknown;
			name?: unknown;
			lessons?: Array<{ status?: unknown }>;
			assignments?: Array<{ status?: unknown }>;
		};
		try {
			data = JSON.parse(await fsp.readFile(filePath, 'utf8'));
		} catch {
			// Skip unreadable/malformed JSON rather than failing the whole listing.
			continue;
		}
		// A real curriculum has a string `id` and `name`. Plan input files
		// (e.g. `*-plan.json`) only carry a `lessons` array and must be excluded.
		if (typeof data.id !== 'string' || typeof data.name !== 'string') continue;
		if (!('lessons' in data) && !('assignments' in data)) continue;
		const lessons = Array.isArray(data.lessons) ? data.lessons : [];
		const assignments = Array.isArray(data.assignments) ? data.assignments : [];
		summaries.push({
			id: data.id,
			name: data.name,
			lessonsCompleted: lessons.filter((lesson) => lesson?.status === 'completed').length,
			lessonsTotal: lessons.length,
			assignmentsCompleted: assignments.filter((assignment) => assignment?.status === 'completed').length,
			assignmentsTotal: assignments.length
		});
	}
	return summaries.sort((a, b) => a.name.localeCompare(b.name));
}

export async function readCurriculum(id: string): Promise<any> {
	if (!/^[a-z0-9-]+$/.test(id)) {
		throw new Error(`invalid curriculum id: ${id}`);
	}
	const filePath = _safeJoin(STATE_ROOT, `${id}.json`);
	const raw = await fsp.readFile(filePath, 'utf8');
	return JSON.parse(raw);
}

interface CurriculumAssignment {
	id: number;
	title?: string;
	status?: string;
	workspace_path?: string;
}

interface Curriculum {
	id: string;
	name?: string;
	assignments?: CurriculumAssignment[];
}

async function findAssignment(
	curriculumId: string,
	assignmentId: number
): Promise<{ curriculum: Curriculum; assignment: CurriculumAssignment }> {
	const curriculum = (await readCurriculum(curriculumId)) as Curriculum;
	const assignments = Array.isArray(curriculum.assignments) ? curriculum.assignments : [];
	const assignment = assignments.find((candidate) => candidate.id === assignmentId);
	if (!assignment) {
		throw new Error(`assignment ${assignmentId} not found in curriculum ${curriculumId}`);
	}
	return { curriculum, assignment };
}

export interface AssignmentPrompt {
	raw: string;
	frontMatter: Record<string, any>;
	body: string;
}

export async function readAssignmentPrompt(
	curriculumId: string,
	assignmentId: number
): Promise<AssignmentPrompt> {
	const { assignment } = await findAssignment(curriculumId, assignmentId);
	if (!assignment.workspace_path) {
		throw new Error(`assignment ${assignmentId} in curriculum ${curriculumId} has no workspace_path`);
	}
	const readmePath = path.join(assignment.workspace_path, 'README.md');
	let raw: string;
	try {
		raw = await fsp.readFile(readmePath, 'utf8');
	} catch {
		throw new Error(`assignment directory or README.md not found: ${readmePath}`);
	}
	const parsed = matter(raw);
	return { raw, frontMatter: parsed.data, body: parsed.content };
}

export async function readAnswer(curriculumId: string, assignmentId: number): Promise<string> {
	const { assignment } = await findAssignment(curriculumId, assignmentId);
	if (!assignment.workspace_path) {
		throw new Error(`assignment ${assignmentId} in curriculum ${curriculumId} has no workspace_path`);
	}
	try {
		return await fsp.readFile(path.join(assignment.workspace_path, 'answer.md'), 'utf8');
	} catch {
		return '';
	}
}

export async function writeAnswer(
	curriculumId: string,
	assignmentId: number,
	body: string
): Promise<void> {
	const { assignment } = await findAssignment(curriculumId, assignmentId);
	if (!assignment.workspace_path) {
		throw new Error(`assignment ${assignmentId} in curriculum ${curriculumId} has no workspace_path`);
	}
	await fsp.mkdir(assignment.workspace_path, { recursive: true });
	await fsp.writeFile(path.join(assignment.workspace_path, 'answer.md'), body, 'utf8');
}

export async function listAssignmentFiles(
	curriculumId: string,
	assignmentId: number
): Promise<Array<{ name: string; frontMatter: Record<string, any> | null }>> {
	const { assignment } = await findAssignment(curriculumId, assignmentId);
	if (!assignment.workspace_path) {
		throw new Error(`assignment ${assignmentId} in curriculum ${curriculumId} has no workspace_path`);
	}
	const dir = assignment.workspace_path;
	let entries: string[];
	try {
		entries = await fsp.readdir(dir);
	} catch {
		return [];
	}
	const mdNames = entries.filter((entry) => entry.endsWith('.md'));
	const rank = (name: string): number => (name === 'README.md' ? 0 : name === 'answer.md' ? 1 : 2);
	mdNames.sort((a, b) => {
		const byRank = rank(a) - rank(b);
		return byRank !== 0 ? byRank : a.localeCompare(b);
	});
	const files: Array<{ name: string; frontMatter: Record<string, any> | null }> = [];
	for (const name of mdNames) {
		let frontMatter: Record<string, any> | null = null;
		try {
			const raw = await fsp.readFile(path.join(dir, name), 'utf8');
			const parsed = matter(raw);
			if (name === 'README.md') {
				frontMatter = parsed.data;
			} else if (Object.keys(parsed.data).length > 0) {
				frontMatter = parsed.data;
			}
		} catch {
			frontMatter = null;
		}
		files.push({ name, frontMatter });
	}
	return files;
}