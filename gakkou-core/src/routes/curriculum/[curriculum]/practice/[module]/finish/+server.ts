import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { listPracticeModules, loadQuestionType, markAnswer, recordPracticeRun } from '$lib';
import { coerceAnswer } from '$lib/practice/answers';

interface FinishItem {
	typeId?: unknown;
	seed?: unknown;
	answer?: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null;
}

// POST /curriculum/<curriculum>/practice/<module>/finish
//
// The authoritative end-of-run handler. Re-marks EVERY item server-side (client
// correctness claims are never trusted), computes the run score, records it as
// the single mastery writer, and returns per-question results.
//
// Body: { items: [{ typeId, seed, answer }, ...] }
// → { score, correctCount, total, results: [{ correct, solution }] }
export const POST: RequestHandler = async ({ params, request }) => {
	const { modules } = await listPracticeModules(params.curriculum);
	const module = modules.find((m) => m.id === params.module);
	if (!module) {
		return json({ error: `Practice module '${params.module}' not found.` }, { status: 404 });
	}

	let body: { items?: unknown };
	try {
		body = await request.json();
	} catch {
		return json({ error: 'Invalid JSON body.' }, { status: 400 });
	}

	if (!Array.isArray(body.items) || body.items.length === 0) {
		return json({ error: 'Missing question items.' }, { status: 400 });
	}

	const items = body.items as FinishItem[];
	const results: Array<{ correct: boolean; solution: string | null }> = [];
	let correctCount = 0;

	for (const item of items) {
		if (!isRecord(item) || typeof item.typeId !== 'string' || typeof item.seed !== 'string') {
			return json({ error: 'Malformed question item.' }, { status: 400 });
		}
		if (!module.questionTypes.includes(item.typeId)) {
			return json(
				{ error: `Question type '${item.typeId}' is not part of this module.` },
				{ status: 400 }
			);
		}

		const type = await loadQuestionType(item.typeId);
		const answer = coerceAnswer(item.answer, type.manifest.ui);
		const mark = await markAnswer(type.modulePath, item.seed, answer);
		results.push({ correct: mark.correct, solution: mark.solution ?? null });
		if (mark.correct) correctCount++;
	}

	const total = items.length;
	const score = `${correctCount}/${total}`;
	// Match the legacy all-at-once action: attribute the run to the first
	// question type drawn for the module.
	const questionType = items[0] && typeof items[0].typeId === 'string' ? items[0].typeId : undefined;
	await recordPracticeRun(params.curriculum, params.module, score, questionType);

	return json({ score, correctCount, total, results });
};
