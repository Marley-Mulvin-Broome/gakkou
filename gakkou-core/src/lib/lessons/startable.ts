export interface PlanLesson {
	id: number;
	title: string;
	status: string;
	type: string;
	combines?: number[];
	requires?: string[];
}

const INTEGER_RE = /^-?\d+$/;

function toLessonId(value: unknown): number | null {
	if (typeof value === 'number' && Number.isInteger(value)) return value;
	if (typeof value === 'string' && INTEGER_RE.test(value.trim())) {
		return Number.parseInt(value.trim(), 10);
	}
	return null;
}

function normalizePrereqs(ids: Iterable<number>, valid: Set<number>): number[] {
	const seen = new Set<number>();
	for (const id of ids) {
		if (valid.has(id)) seen.add(id);
	}
	return [...seen].sort((a, b) => a - b);
}

export function buildPrereqMap(lessons: PlanLesson[]): Map<number, number[]> {
	const valid = new Set<number>(lessons.map((lesson) => lesson.id));
	const map = new Map<number, number[]>();

	for (let i = 0; i < lessons.length; i++) {
		const lesson = lessons[i];
		const prereqs = new Set<number>();

		if (i > 0) {
			prereqs.add(lessons[i - 1].id);
		}

		if (Array.isArray(lesson.requires)) {
			for (const entry of lesson.requires) {
				const id = toLessonId(entry);
				if (id !== null && valid.has(id)) prereqs.add(id);
			}
		}

		if (lesson.type === 'combined' && Array.isArray(lesson.combines)) {
			for (const entry of lesson.combines) {
				const id = toLessonId(entry);
				if (id !== null && valid.has(id)) prereqs.add(id);
			}
		}

		map.set(lesson.id, normalizePrereqs(prereqs, valid));
	}

	return map;
}

export function isStartable(
	lesson: PlanLesson,
	prereqMap: Map<number, number[]>,
	completed: Set<number>
): boolean {
	const prereqs = prereqMap.get(lesson.id);
	if (!prereqs || prereqs.length === 0) return true;
	for (const id of prereqs) {
		if (!completed.has(id)) return false;
	}
	return true;
}

export function nextStartableLesson(lessons: PlanLesson[]): PlanLesson | null {
	const prereqMap = buildPrereqMap(lessons);
	const completed = new Set<number>(
		lessons.filter((lesson) => lesson.status === 'completed').map((lesson) => lesson.id)
	);

	for (const lesson of lessons) {
		if (lesson.status === 'completed') continue;
		if (isStartable(lesson, prereqMap, completed)) return lesson;
	}

	return null;
}

export function resolveStartTarget(lessons: PlanLesson[], targetLessonId: number): PlanLesson | null {
	const prereqMap = buildPrereqMap(lessons);
	const completed = new Set<number>(
		lessons.filter((lesson) => lesson.status === 'completed').map((lesson) => lesson.id)
	);

	const target = lessons.find((lesson) => lesson.id === targetLessonId);
	if (target && target.status !== 'completed' && isStartable(target, prereqMap, completed)) {
		return target;
	}

	return nextStartableLesson(lessons);
}

export function buildStartPrompt(curriculumName: string, lesson: PlanLesson): string {
	return `Teach me lesson ${lesson.id}: "${lesson.title}" in "${curriculumName}".`;
}
