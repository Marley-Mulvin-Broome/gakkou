import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { listPracticeModules, loadQuestionType, markAnswer } from '$lib';
import { coerceAnswer } from '$lib/practice/answers';

// POST /curriculum/<curriculum>/practice/<module>/check
//
// Marks a SINGLE question for instant feedback during the guided session. It
// does NOT record mastery — the authoritative run score is recomputed by the
// `finish` endpoint. Body: { typeId, seed, answer, ui? } → { correct, solution }.
export const POST: RequestHandler = async ({ params, request }) => {
	const { modules } = await listPracticeModules(params.curriculum);
	const module = modules.find((m) => m.id === params.module);
	if (!module) {
		return json({ error: `Practice module '${params.module}' not found.` }, { status: 404 });
	}

	let body: { typeId?: unknown; seed?: unknown; answer?: unknown };
	try {
		body = await request.json();
	} catch {
		return json({ error: 'Invalid JSON body.' }, { status: 400 });
	}

	const typeId = typeof body.typeId === 'string' ? body.typeId : '';
	if (!module.questionTypes.includes(typeId)) {
		return json({ error: `Question type '${typeId}' is not part of this module.` }, { status: 400 });
	}
	if (typeof body.seed !== 'string') {
		return json({ error: 'Missing question seed.' }, { status: 400 });
	}

	const type = await loadQuestionType(typeId);
	// Coerce using the server-loaded manifest `ui`, not the client's claim.
	const answer = coerceAnswer(body.answer, type.manifest.ui);
	const mark = await markAnswer(type.modulePath, body.seed, answer);
	return json({ correct: mark.correct, solution: mark.solution ?? null });
};
