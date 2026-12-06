import type { MasteryStatus } from '$lib/practice/questionTypes';

export type WidgetSize = 'small' | 'medium' | 'large';

export interface WidgetPracticeModule {
	id: string;
	title: string;
	status: MasteryStatus;
	streak: number;
	bestStreak: number;
	attempts: number;
	masteryThreshold: number;
}

export interface AppWidget {
	id: string;
	name: string;
	size: WidgetSize;
	component: string;
}

export interface WidgetConfigEntry {
	id: string;
	size?: WidgetSize;
	config?: Record<string, unknown>;
}

export interface WidgetsConfig {
	widgets: WidgetConfigEntry[];
}

export interface WidgetDescriptor {
	id: string;
	name: string;
	size: WidgetSize;
	appId: string | null;
	component: string | null;
	config?: Record<string, unknown>;
}

export interface WidgetLesson {
	id: number;
	title: string;
	status: string;
	type: string;
	combines: number[];
	requires: string[];
	core_idea: string;
}

export interface WidgetAssignment {
	id: number;
	title: string;
	status: string;
	triggerLessons: number[];
	score: string | null;
}

export interface WidgetCurriculum {
	id: string;
	name: string;
	deadline: string | null;
	archived: boolean;
	lessons: WidgetLesson[];
	assignments?: WidgetAssignment[];
	practice?: WidgetPracticeModule[];
}

export interface WidgetContext {
	today: string;
	apps: { id: string; name: string; icon?: string; default?: boolean; description?: string }[];
	curricula: WidgetCurriculum[];
}

export interface WidgetProps {
	size: WidgetSize;
	context: WidgetContext;
	config?: Record<string, unknown>;
}

export const WIDGET_SIZES: readonly WidgetSize[] = ['small', 'medium', 'large'];

export function isWidgetSize(value: unknown): value is WidgetSize {
	return typeof value === 'string' && (WIDGET_SIZES as readonly string[]).includes(value);
}

/**
 * Parse and validate an app manifest's `widgets` array. Malformed entries are
 * skipped rather than failing the whole app (mirrors the tolerant manifest
 * validation in `apps/registry.ts`).
 */
export function parseAppWidgets(raw: unknown): AppWidget[] {
	if (!Array.isArray(raw)) return [];
	const widgets: AppWidget[] = [];
	for (const candidate of raw) {
		if (typeof candidate !== 'object' || candidate === null) continue;
		const widget = candidate as Record<string, unknown>;
		if (typeof widget.id !== 'string' || widget.id.length === 0) continue;
		if (typeof widget.name !== 'string' || widget.name.length === 0) continue;
		if (typeof widget.component !== 'string' || widget.component.length === 0) continue;
		if (!isWidgetSize(widget.size)) continue;
		widgets.push({
			id: widget.id,
			name: widget.name,
			size: widget.size,
			component: widget.component
		});
	}
	return widgets;
}
