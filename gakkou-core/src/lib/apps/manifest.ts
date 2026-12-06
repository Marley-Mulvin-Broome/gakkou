import type { AppWidget } from '../widgets/manifest';

export interface AppEntry {
	routes: string;
	lib?: string;
}

export interface AppManifest {
	id: string;
	name: string;
	version: string;
	icon?: string;
	default?: boolean;
	entry: AppEntry;
	description?: string;
	widgets?: AppWidget[];
}
