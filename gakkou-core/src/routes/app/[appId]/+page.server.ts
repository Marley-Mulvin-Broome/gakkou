import type { PageServerLoad } from './$types';
import { listApps } from '$lib';

export const load: PageServerLoad = async ({ params }) => {
	const apps = await listApps();
	const app = apps.find((candidate) => candidate.id === params.appId);
	return { app: app ?? null };
};
