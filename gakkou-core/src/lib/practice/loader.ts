// Practice loader — locate and load practice modules and question types.
//
// The practice root is resolved in this order (mirroring the apps registry):
//   1. GAKKOU_PRACTICE_ROOT env var
//   2. <cwd>/../practice
//   3. <cwd>/practice

import { promises as fsp } from 'node:fs';
import path from 'node:path';
import type {
	PracticeModule,
	PracticeModulesFile,
	QuestionTypeManifest
} from './questionTypes';

async function exists(p: string): Promise<boolean> {
	try {
		await fsp.access(p);
		return true;
	} catch {
		return false;
	}
}

let practiceRootPromise: Promise<string> | undefined;

function resolvePracticeRoot(): Promise<string> {
	if (!practiceRootPromise) {
		practiceRootPromise = (async () => {
			if (process.env.GAKKOU_PRACTICE_ROOT) {
				return path.resolve(process.env.GAKKOU_PRACTICE_ROOT);
			}
			const parent = path.resolve(process.cwd(), '../practice');
			if (await exists(parent)) return parent;
			return path.resolve(process.cwd(), 'practice');
		})();
	}
	return practiceRootPromise;
}

async function practiceRoot(): Promise<string> {
	return resolvePracticeRoot();
}

const ID_RE = /^[a-z0-9-]+$/;

function safeJoin(root: string, ...segments: string[]): string {
	const result = path.resolve(root, ...segments);
	if (result !== root && !result.startsWith(root + path.sep)) {
		throw new Error('path traversal');
	}
	return result;
}

/**
 * Load the module definitions for a curriculum from
 * `practice/<curriculum-id>/modules.json`. Returns an empty list if the file or
 * directory is absent.
 */
export async function listPracticeModules(curriculumId: string): Promise<PracticeModulesFile> {
	if (!ID_RE.test(curriculumId)) {
		throw new Error(`invalid curriculum id: ${curriculumId}`);
	}
	const root = await practiceRoot();
	const filePath = safeJoin(root, curriculumId, 'modules.json');
	try {
		const raw = await fsp.readFile(filePath, 'utf8');
		const data = JSON.parse(raw) as PracticeModulesFile;
		const modules = Array.isArray(data.modules) ? data.modules : [];
		modules.sort((a, b) => a.order - b.order);
		return { curriculum_id: data.curriculum_id ?? curriculumId, modules };
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
			return { curriculum_id: curriculumId, modules: [] };
		}
		throw error;
	}
}

/**
 * Load a single practice module by id. Throws if not found.
 */
export async function loadPracticeModule(
	curriculumId: string,
	moduleId: string
): Promise<PracticeModule> {
	const { modules } = await listPracticeModules(curriculumId);
	const found = modules.find((m) => m.id === moduleId);
	if (!found) {
		throw new Error(`practice module '${moduleId}' not found in curriculum '${curriculumId}'`);
	}
	return found;
}

export interface LoadedQuestionType {
	manifest: QuestionTypeManifest;
	modulePath: string;
	dir: string;
}

/**
 * Load a question type's manifest + module path from
 * `practice/question-types/<type-id>/`.
 */
export async function loadQuestionType(typeId: string): Promise<LoadedQuestionType> {
	if (!ID_RE.test(typeId)) {
		throw new Error(`invalid question type id: ${typeId}`);
	}
	const root = await practiceRoot();
	const dir = safeJoin(root, 'question-types', typeId);
	const manifestPath = path.join(dir, 'manifest.json');
	const modulePath = path.join(dir, 'module.js');

	const raw = await fsp.readFile(manifestPath, 'utf8');
	const manifest = JSON.parse(raw) as QuestionTypeManifest;
	if (!(await exists(modulePath))) {
		throw new Error(`question type '${typeId}' is missing module.js`);
	}
	return { manifest, modulePath, dir };
}
