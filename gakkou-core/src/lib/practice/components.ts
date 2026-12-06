// Custom question-type component discovery (§5.5).
//
// Question types may declare an optional `component` in their manifest (§5.6):
//
//   "component": { "path": "component.svelte", "scope": "input" | "full" }
//
// The component is compiled at build time (trusted client code — unlike
// `generate`/`mark`, which are sandboxed server-side). It is discovered via an
// eager `import.meta.glob` over `$practice/question-types/**/component.svelte`
// and resolved by the question-type id + manifest-declared path (relative to the
// question-type dir).

import type { Component } from 'svelte';
import type { QuestionComponent } from './questionTypes';

// Eager glob: components are loaded at module-load time so they can be handed
// straight to <svelte:component>. Keyed by filesystem path.
const modules: Record<string, { default: Component }> = import.meta.glob(
	'$practice/question-types/**/component.svelte',
	{ eager: true }
);

export interface ResolvedQuestionComponent {
	scope: 'input' | 'full';
	component: Component;
}

/**
 * Resolve the custom component for a question type, if its manifest declares one.
 * Returns `undefined` when there is no declaration (use the template `ui` kind)
 * or when the declared path cannot be found (fall back per §5.5).
 */
export function resolveCustomComponent(
	typeId: string,
	declaration: QuestionComponent | undefined
): ResolvedQuestionComponent | undefined {
	if (!declaration) return undefined;

	const relPath = declaration.path.replace(/^\/+/, '');
	const suffix = `question-types/${typeId}/${relPath}`;
	for (const [key, mod] of Object.entries(modules)) {
		if (key.endsWith(`/${suffix}`) || key.endsWith(suffix)) {
			return { scope: declaration.scope, component: mod.default };
		}
	}
	return undefined;
}
