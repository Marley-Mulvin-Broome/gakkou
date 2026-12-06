// Practice / mastery subsystem — question-type contract types.
//
// These mirror the shapes described in app-system-spec.md §5. The sandboxed
// question modules (practice/question-types/<type-id>/module.js) are described
// by a manifest (JSON) and expose `generate` / `mark` functions. The core
// renders their output through a typed UI descriptor (see §5.4), never through
// arbitrary UI injected by the module.

/**
 * The `ui` kind selects which built-in widget renders a question's answer input.
 * See app-system-spec.md §5.4 for the answer shape each kind expects.
 */
export type QuestionUiKind =
	| 'expression'
	| 'multiple-choice'
	| 'numeric'
	| 'boolean'
	| 'markdown-answer';

/**
 * Optional custom Svelte component declaration. When present, the core tries to
 * mount a trusted, build-time-compiled component instead of the template `ui`
 * widget. `scope` selects whether the component replaces only the input area
 * (`input`) or the entire question card (`full`). See §5.5.
 */
export interface QuestionComponent {
	path: string;
	scope: 'input' | 'full';
}

/**
 * A question-type manifest (practice/question-types/<type-id>/manifest.json).
 */
export interface QuestionTypeManifest {
	id: string;
	name: string;
	version: string;
	ui: QuestionUiKind;
	component?: QuestionComponent;
}

/** Optional per-run scratch state handed to `generate(rng, state)`. JSON-plain, mutable. */
export type GenerateState = Record<string, unknown>;

/**
 * Result of a question type's `generate(rng, state)` call. `prompt` is a
 * markdown+LaTeX string; `seed` is an opaque string that lets `mark` regenerate
 * the same question deterministically.
 *
 * `options` is an optional extension beyond the base `{ prompt, seed }` contract
 * (§5.3): a question type whose `ui` is `multiple-choice` returns the rendered
 * option texts here so the core can build the selectable list (§5.4). It remains
 * plain-serialisable and is ignored for other `ui` kinds.
 *
 * `state` is the post-generate scratch state. It is server-internal only and is
 * never sent to the client; the server threads it back into the next
 * `generate` call for the same question type within a run.
 */
export interface GeneratedQuestion {
	prompt: string;
	seed: string;
	options?: Array<{ text: string }>;
	state?: GenerateState;
}

/**
 * Result of a question type's `mark(seed, answer)` call. Pure in (seed, answer).
 */
export interface MarkResult {
	correct: boolean;
	marks: number;
	maxMarks: number;
	solution?: string;
}

/**
 * A practice module definition, from practice/<curriculum-id>/modules.json.
 */
export interface PracticeModule {
	id: string;
	title: string;
	order: number;
	questionTypes: string[];
	masteryThreshold: number;
	questionsPerRun: number;
}

/**
 * The parsed contents of practice/<curriculum-id>/modules.json.
 */
export interface PracticeModulesFile {
	curriculum_id: string;
	modules: PracticeModule[];
}

/**
 * Mastery status for a single module.
 */
export type MasteryStatus = 'mastered' | 'practicing' | 'not_started';

/**
 * A single history entry recorded after each practice run.
 */
export interface PracticeHistoryEntry {
	ts: string;
	score: string;
	questionType?: string;
}

/**
 * Per-module mastery state.
 */
export interface ModulePracticeState {
	status: MasteryStatus;
	streak: number;
	bestStreak: number;
	attempts: number;
	masteryThreshold?: number;
	history: PracticeHistoryEntry[];
}

/**
 * The top-level practice state file, state/<curriculum-id>.practice.json
 * (app-system-spec.md §5.2). Written exclusively by the CLI.
 */
export interface PracticeState {
	curriculum_id: string;
	modules: Record<string, ModulePracticeState>;
}

/**
 * The seeded RNG surface handed to `generate(rng, state)`. A small,
 * deterministic PRNG implementation (mulberry32) is injected by the sandbox so
 * question generation is reproducible from a session seed. The optional second
 * `state` argument is a per-run, JSON-plain, mutable scratch object: mutate it
 * (do not reassign it) to remember what has been produced; it does not affect
 * `mark`, so anything `mark` needs must be packed into the returned `seed`
 * string.
 */
export interface SeededRng {
	/** Uniform float in [0, 1). */
	random: () => number;
	/** Integer in [min, max] inclusive. */
	int: (min: number, max: number) => number;
}
