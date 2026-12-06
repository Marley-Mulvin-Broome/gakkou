import type { PageServerLoad } from './$types';
import { listPracticeModules, readPracticeState } from '$lib';

export const load: PageServerLoad = async ({ params }) => {
	const { modules, curriculum_id } = await listPracticeModules(params.curriculum);
	const state = await readPracticeState(params.curriculum);
	return {
		curriculumId: curriculum_id,
		modules,
		mastery: state?.modules ?? {}
	};
};
