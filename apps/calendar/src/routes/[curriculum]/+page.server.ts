import { error, fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { readCurriculum } from '$lib/server/state';
import { setPaceDeadline } from '$lib/server/cli';
import { addDays, isIsoDate } from '$lib/calendar/schedule';

const DEFAULT_HORIZON_DAYS = 28;

function utcToday(): string {
	const now = new Date();
	const y = now.getUTCFullYear();
	const m = String(now.getUTCMonth() + 1).padStart(2, '0');
	const d = String(now.getUTCDate()).padStart(2, '0');
	return `${y}-${m}-${d}`;
}

export const load: PageServerLoad = async ({ params }) => {
	let curriculum: any;
	try {
		curriculum = await readCurriculum(params.curriculum);
	} catch {
		error(404, 'Curriculum not found');
	}

	const rawLessons = Array.isArray(curriculum.lessons) ? curriculum.lessons : [];
	const lessons = rawLessons.map((lesson: any) => ({
		id: typeof lesson.id === 'number' ? lesson.id : Number(lesson.id),
		title: typeof lesson.title === 'string' ? lesson.title : '',
		status: typeof lesson.status === 'string' ? lesson.status : 'pending'
	}));

	const pace = curriculum.pace;
	const deadline =
		pace && pace.type === 'deadline' && typeof pace.deadline === 'string' ? pace.deadline : null;

	const today = utcToday();

	return {
		curriculumId: params.curriculum,
		curriculumName: typeof curriculum.name === 'string' ? curriculum.name : params.curriculum,
		hasDeadline: deadline !== null,
		deadline,
		today,
		previewDeadline: deadline ?? addDays(today, DEFAULT_HORIZON_DAYS),
		lessons
	};
};

export const actions: Actions = {
	setDeadline: async ({ params, request }) => {
		const curriculumId = params.curriculum;
		const data = await request.formData();
		const deadline = String(data.get('deadline') ?? '').trim();

		if (!isIsoDate(deadline)) {
			return fail(400, { message: `Invalid date "${deadline}". Use YYYY-MM-DD.` });
		}

		const today = utcToday();
		if (deadline <= today) {
			return fail(400, {
				message: `Deadline ${deadline} must be a future date.`
			});
		}

		const result = await setPaceDeadline(curriculumId, deadline);
		if (!result.ok) {
			return fail(500, { message: result.stderr || 'Failed to set deadline.' });
		}

		return { success: true, deadline };
	}
};
