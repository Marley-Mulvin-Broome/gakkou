import { promises as fsp } from 'node:fs';
import type { Dirent } from 'node:fs';
import path from 'node:path';
import type { AppManifest } from './manifest';
import { parseAppWidgets } from '../widgets/manifest';

const ID_RE = /^[a-z0-9-]+$/;

async function exists(p: string): Promise<boolean> {
	try {
		await fsp.access(p);
		return true;
	} catch {
		return false;
	}
}

async function resolveAppsRoot(): Promise<string> {
	if (process.env.GAKKOU_APPS_ROOT) {
		return path.resolve(process.env.GAKKOU_APPS_ROOT);
	}
	const parent = path.resolve(process.cwd(), '../apps');
	if (await exists(parent)) {
		return parent;
	}
	return path.resolve(process.cwd(), 'apps');
}

function validateManifest(raw: unknown, source: string): AppManifest {
	if (typeof raw !== 'object' || raw === null) {
		throw new Error(`manifest is not an object: ${source}`);
	}
	const m = raw as Record<string, unknown>;
	if (typeof m.id !== 'string' || !ID_RE.test(m.id)) {
		throw new Error(`manifest has invalid id: ${source}`);
	}
	if (typeof m.name !== 'string' || m.name.length === 0) {
		throw new Error(`manifest has invalid name: ${source}`);
	}
	if (typeof m.version !== 'string') {
		throw new Error(`manifest has invalid version: ${source}`);
	}
	if (typeof m.entry !== 'object' || m.entry === null) {
		throw new Error(`manifest has invalid entry: ${source}`);
	}
	const entry = m.entry as Record<string, unknown>;
	if (typeof entry.routes !== 'string' || entry.routes.length === 0) {
		throw new Error(`manifest has invalid entry.routes: ${source}`);
	}
	const manifest: AppManifest = {
		id: m.id,
		name: m.name,
		version: m.version,
		entry: { routes: entry.routes }
	};
	if (typeof m.icon === 'string') manifest.icon = m.icon;
	if (typeof m.default === 'boolean') manifest.default = m.default;
	if (typeof entry.lib === 'string') manifest.entry.lib = entry.lib;
	if (typeof m.description === 'string') manifest.description = m.description;
	const widgets = parseAppWidgets(m.widgets);
	if (widgets.length > 0) manifest.widgets = widgets;
	return manifest;
}

export async function listApps(): Promise<AppManifest[]> {
	const root = await resolveAppsRoot();
	let entries: Dirent[];
	try {
		entries = await fsp.readdir(root, { withFileTypes: true });
	} catch {
		return [];
	}
	const manifests: AppManifest[] = [];
	for (const entry of entries) {
		if (!entry.isDirectory()) continue;
		const manifestPath = path.join(root, entry.name, 'manifest.json');
		if (!(await exists(manifestPath))) continue;
		try {
			const raw = await fsp.readFile(manifestPath, 'utf8');
			manifests.push(validateManifest(JSON.parse(raw), manifestPath));
		} catch {
			continue;
		}
	}
	return manifests.sort((a, b) => a.name.localeCompare(b.name));
}

export async function getDefaultApp(): Promise<AppManifest | undefined> {
	const apps = await listApps();
	return apps.find((app) => app.default === true);
}
