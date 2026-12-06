import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { readCurriculum } from '$lib/server/state';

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
		status: typeof lesson.status === 'string' ? lesson.status : 'pending',
		type: typeof lesson.type === 'string' ? lesson.type : 'unit',
		combines: Array.isArray(lesson.combines)
			? lesson.combines.map((n: any) => Number(n)).filter((n: number) => Number.isFinite(n))
			: [],
		core_idea: typeof lesson.core_idea === 'string' ? lesson.core_idea : ''
	}));

	return {
		curriculumName: typeof curriculum.name === 'string' ? curriculum.name : params.curriculum,
		lessons
	};
};
