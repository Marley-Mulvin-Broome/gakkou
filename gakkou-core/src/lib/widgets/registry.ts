// Widget registry: built-in widgets + app-contributed widget components.
//
// Built-in widgets live in the core (`$lib/components/widgets/*.svelte`) and are
// keyed by a stable id. Apps contribute widgets by declaring them in their
// manifest; the declared component path is relative to the app directory
// (e.g. "src/widgets/CalendarWidget.svelte").
//
// Components are discovered with an eager `import.meta.glob` (mirroring
// `$lib/practice/components.ts`) so they can be handed straight to
// `<svelte:component>`. App manifests are also globbed so this module stays
// free of `node:fs` and can be imported from client components.

import type { Component } from 'svelte';
import {
	parseAppWidgets,
	type AppWidget,
	type WidgetDescriptor,
	type WidgetsConfig
} from './manifest';
import AppsWidget from '$lib/components/widgets/AppsWidget.svelte';
import PracticeWidget from '$lib/components/widgets/PracticeWidget.svelte';

const builtins: Record<string, Component<any>> = {
	apps: AppsWidget,
	practice: PracticeWidget
};

const builtinNames: Record<string, string> = {
	apps: 'Apps',
	practice: 'Practice'
};

const widgetModules: Record<string, { default: Component }> = import.meta.glob(
	'$apps/*/src/widgets/**/*.svelte',
	{ eager: true }
);

const manifestModules: Record<string, { default: unknown }> = import.meta.glob(
	'$apps/*/manifest.json',
	{ eager: true }
);

interface AppWidgetRecord extends AppWidget {
	appId: string;
}

/**
 * Collect widget declarations from every app manifest (id + declared widgets).
 * Malformed entries are skipped, matching the tolerant manifest validation in
 * `$lib/apps/registry.ts`.
 */
export function collectAppWidgets(): AppWidgetRecord[] {
	const widgets: AppWidgetRecord[] = [];
	for (const mod of Object.values(manifestModules)) {
		const manifest = mod?.default as Record<string, unknown> | undefined;
		if (typeof manifest !== 'object' || manifest === null) continue;
		if (typeof manifest.id !== 'string' || manifest.id.length === 0) continue;
		for (const widget of parseAppWidgets(manifest.widgets)) {
			widgets.push({ ...widget, appId: manifest.id });
		}
	}
	return widgets;
}

/**
 * Resolve a widget's Svelte component. Built-in widgets match by id; app widgets
 * match by (appId, declared component path) using suffix matching, mirroring
 * `resolveCustomComponent` in `$lib/practice/components.ts`.
 */
export function resolveWidgetComponent(descriptor: WidgetDescriptor): Component | undefined {
	if (descriptor.appId === null) {
		return builtins[descriptor.id];
	}
	if (!descriptor.component) return undefined;
	const relPath = descriptor.component.replace(/^\/+/, '');
	const suffix = `${descriptor.appId}/${relPath}`;
	for (const [key, mod] of Object.entries(widgetModules)) {
		if (key.endsWith(`/${suffix}`) || key.endsWith(suffix)) {
			return mod.default;
		}
	}
	return undefined;
}

/**
 * Expand a widgets config into concrete descriptors, in config order. Unknown
 * widget ids are skipped. A `size` in the config overrides the widget's
 * declared size. The entry's `config` is attached verbatim.
 */
export async function resolveWidgetDescriptors(config: WidgetsConfig): Promise<WidgetDescriptor[]> {
	const appWidgets = collectAppWidgets();
	const descriptors: WidgetDescriptor[] = [];
	for (const entry of config.widgets) {
		if (entry.id in builtins) {
			descriptors.push({
				id: entry.id,
				name: builtinNames[entry.id] ?? entry.id,
				size: entry.size ?? 'large',
				appId: null,
				component: null,
				...(entry.config ? { config: entry.config } : {})
			});
			continue;
		}
		const widget = appWidgets.find((candidate) => candidate.id === entry.id);
		if (!widget) continue;
		descriptors.push({
			id: widget.id,
			name: widget.name,
			size: entry.size ?? widget.size,
			appId: widget.appId,
			component: widget.component,
			...(entry.config ? { config: entry.config } : {})
		});
	}
	return descriptors;
}
