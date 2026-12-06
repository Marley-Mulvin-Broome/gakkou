import type { PageServerLoad } from './$types';
import { listCurricula } from '$lib/server/state';

export const load: PageServerLoad = async () => {
	const curricula = await listCurricula();
	return {
		curricula: curricula.map((c) => ({ id: c.id, name: c.name }))
	};
};
