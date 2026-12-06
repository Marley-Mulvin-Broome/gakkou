import { promises as fsp } from 'node:fs';
import path from 'node:path';
import { isWidgetSize, type WidgetConfigEntry, type WidgetsConfig } from './manifest';

export const DEFAULT_WIDGETS_CONFIG: WidgetsConfig = {
	widgets: [
		{ id: 'practice', size: 'large' },
		{ id: 'apps', size: 'large' }
	]
};

async function exists(p: string): Promise<boolean> {
	try {
		await fsp.access(p);
		return true;
	} catch {
		return false;
	}
}

/**
 * Resolve the widget config path, in priority order:
 *   1. `GAKKOU_CONFIG` env var
 *   2. `<cwd>/gakkou.config.json`
 *   3. `<cwd>/../gakkou.config.json`
 */
export async function resolveWidgetsConfigPath(): Promise<string | null> {
	if (process.env.GAKKOU_CONFIG) {
		const override = path.resolve(process.env.GAKKOU_CONFIG);
		return (await exists(override)) ? override : null;
	}
	const candidates = [
		path.resolve(process.cwd(), 'gakkou.config.json'),
		path.resolve(process.cwd(), '../gakkou.config.json')
	];
	for (const candidate of candidates) {
		if (await exists(candidate)) return candidate;
	}
	return null;
}

function parseEntry(raw: unknown): WidgetConfigEntry | null {
	if (typeof raw !== 'object' || raw === null) return null;
	const entry = raw as Record<string, unknown>;
	if (typeof entry.id !== 'string' || entry.id.length === 0) return null;
	const parsed: WidgetConfigEntry = { id: entry.id };
	if (isWidgetSize(entry.size)) parsed.size = entry.size;
	if (typeof entry.config === 'object' && entry.config !== null) {
		parsed.config = entry.config as Record<string, unknown>;
	}
	return parsed;
}

function parseConfig(raw: unknown): WidgetsConfig | null {
	if (typeof raw !== 'object' || raw === null) return null;
	const data = raw as Record<string, unknown>;
	if (!Array.isArray(data.widgets)) return null;
	const widgets: WidgetConfigEntry[] = [];
	for (const candidate of data.widgets) {
		const entry = parseEntry(candidate);
		if (entry) widgets.push(entry);
	}
	return { widgets };
}

/**
 * Load the widgets config. Falls back to a default apps-only layout when no
 * config file exists or the file is unreadable/invalid.
 */
export async function loadWidgetsConfig(): Promise<WidgetsConfig> {
	const configPath = await resolveWidgetsConfigPath();
	if (!configPath) return DEFAULT_WIDGETS_CONFIG;
	try {
		const raw = await fsp.readFile(configPath, 'utf8');
		return parseConfig(JSON.parse(raw)) ?? DEFAULT_WIDGETS_CONFIG;
	} catch {
		return DEFAULT_WIDGETS_CONFIG;
	}
}
