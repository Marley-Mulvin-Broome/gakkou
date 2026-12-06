import type { LayoutServerLoad } from './$types';
import { listCurricula } from '$lib/server/state';

export const load: LayoutServerLoad = async () => ({
	curricula: await listCurricula()
});
