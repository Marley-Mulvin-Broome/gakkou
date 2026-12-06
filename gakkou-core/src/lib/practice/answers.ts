// Shared answer coercion for the practice session.
//
// The interactive one-question-at-a-time flow posts answers as JSON (not form
// data), and both the per-question `check` and the authoritative `finish`
// endpoints must interpret them identically from the question type's `ui`
// descriptor. Keeping this in one place avoids drift between the endpoints.

import type { QuestionUiKind } from './questionTypes';

/**
 * Coerce a raw client-provided answer into the shape the question type's
 * `mark(seed, answer)` expects, based on its `ui` kind:
 *
 *   - `numeric`         → `number` (or `null` when blank/invalid)
 *   - `multiple-choice` → `number` selected index (or `null` when blank)
 *   - `boolean`         → `boolean` (or `null` when unset)
 *   - everything else   → `string`
 *
 * Tolerant of both JSON natives (number/boolean) and string forms, so it works
 * for JSON endpoint bodies and the (legacy) FormData action alike.
 */
export function coerceAnswer(raw: unknown, ui: QuestionUiKind): unknown {
	if (raw === null || raw === undefined) return null;

	if (ui === 'numeric') {
		if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
		const value = String(raw).trim();
		return value === '' ? null : Number(value);
	}

	if (ui === 'multiple-choice') {
		if (typeof raw === 'number') return raw;
		const value = String(raw).trim();
		return value === '' ? null : Number(value);
	}

	if (ui === 'boolean') {
		if (typeof raw === 'boolean') return raw;
		const value = String(raw);
		if (value === 'true') return true;
		if (value === 'false') return false;
		return null;
	}

	return String(raw);
}
