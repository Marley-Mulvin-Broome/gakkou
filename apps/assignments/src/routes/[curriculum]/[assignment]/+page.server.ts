import { error, fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import {
	listAssignmentFiles,
	readAnswer,
	readAssignmentPrompt,
	readCurriculum,
	writeAnswer
} from '$lib/server/state';
import { completeAssignment, startAssignment } from '$lib/server/cli';

export const load: PageServerLoad = async ({ params }) => {
	const curriculumId = params.curriculum;
	const assignmentId = Number(params.assignment);
	if (!Number.isInteger(assignmentId)) {
		error(404, 'Assignment not found');
	}

	let curriculum: any;
	try {
		curriculum = await readCurriculum(curriculumId);
	} catch {
		error(404, 'Curriculum not found');
	}

	const assignments = Array.isArray(curriculum.assignments) ? curriculum.assignments : [];
	const assignment = assignments.find((candidate: any) => candidate.id === assignmentId);
	if (!assignment) {
		error(404, 'Assignment not found');
	}

	let prompt;
	try {
		prompt = await readAssignmentPrompt(curriculumId, assignmentId);
	} catch {
		error(500, 'assignment workspace missing');
	}

	const answer = await readAnswer(curriculumId, assignmentId);
	const files = await listAssignmentFiles(curriculumId, assignmentId);

	return {
		curriculumId,
		assignment: {
			id: assignment.id,
			title: assignment.title,
			status: assignment.status,
			score: assignment.score ?? null
		},
		prompt: { frontMatter: prompt.frontMatter, body: prompt.body, raw: prompt.raw },
		answer,
		files
	};
};

export const actions: Actions = {
	default: async ({ params, request }) => {
		const curriculumId = params.curriculum;
		const assignmentId = Number(params.assignment);
		if (!Number.isInteger(assignmentId)) {
			return fail(404, { message: 'Assignment not found' });
		}

		const data = await request.formData();
		const actionName = String(data.get('_action') ?? '');

		if (actionName === 'start') {
			const result = await startAssignment(curriculumId, assignmentId);
			if (!result.ok) {
				return fail(403, { message: result.stderr });
			}
			return { started: true };
		}

		if (actionName === 'complete') {
			const score = String(data.get('score') ?? '') || undefined;
			const result = await completeAssignment(curriculumId, assignmentId, score);
			if (!result.ok) {
				return fail(403, { message: result.stderr });
			}
			return { completed: true };
		}

		const body = String(data.get('answer') ?? '');
		await writeAnswer(curriculumId, assignmentId, body);
		return { saved: true };
	}
};