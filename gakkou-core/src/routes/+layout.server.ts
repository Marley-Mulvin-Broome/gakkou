import type { LayoutServerLoad } from './$types';
import { listApps } from '$lib';

export const load: LayoutServerLoad = async () => ({
	apps: await listApps()
});
