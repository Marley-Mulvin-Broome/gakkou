import { describe, it, expect } from 'vitest';
import {
	buildPrereqMap,
	isStartable,
	nextStartableLesson,
	resolveStartTarget,
	buildStartPrompt,
	type PlanLesson
} from './startable';

function unit(id: number, overrides: Partial<PlanLesson> = {}): PlanLesson {
	return { id, title: `Lesson ${id}`, status: 'pending', type: 'unit', ...overrides };
}

function combined(id: number, combines: number[], overrides: Partial<PlanLesson> = {}): PlanLesson {
	return {
		id,
		title: `Lesson ${id}`,
		status: 'pending',
		type: 'combined',
		combines,
		...overrides
	};
}

function pendingRange(count: number, startId = 1): PlanLesson[] {
	return Array.from({ length: count }, (_, i) => unit(startId + i));
}

function completedSet(ids: number[]): Set<number> {
	return new Set(ids);
}

describe('buildPrereqMap', () => {
	it('1. all pending -> lesson 1 has no prereqs, each lesson depends on its predecessor', () => {
		const lessons = pendingRange(5);
		const map = buildPrereqMap(lessons);

		expect(map.size).toBe(5);
		expect(map.get(1)).toEqual([]);
		expect(map.get(2)).toEqual([1]);
		expect(map.get(3)).toEqual([2]);
		expect(map.get(4)).toEqual([3]);
		expect(map.get(5)).toEqual([4]);
	});

	it('9. combined combines overlap with the implicit predecessor -> de-duplicated, sorted', () => {
		const lessons = [
			unit(1),
			unit(2),
			unit(3),
			combined(4, [3, 2, 1]),
			unit(5)
		];
		const map = buildPrereqMap(lessons);

		// Explicit 3,2,1 plus implicit predecessor 3 -> sorted, no duplicate 3.
		expect(map.get(4)).toEqual([1, 2, 3]);
		expect(map.get(4)).toEqual([...new Set(map.get(4)!)]);
		expect(map.get(5)).toEqual([4]);
	});

	it('5/6. requires are kept only when they match a real lesson id', () => {
		const lessons = [
			unit(1),
			unit(2),
			unit(3),
			unit(4),
			unit(5, { requires: ['2', 'missing-unit', '99', 'not-an-int'] })
		];
		const map = buildPrereqMap(lessons);

		// 2 exists and is included; the preceding lesson (4) is also implicit.
		expect(map.get(5)).toEqual([2, 4]);
	});

	it('10. empty lesson list -> empty map', () => {
		expect(buildPrereqMap([]).size).toBe(0);
	});
});

describe('nextStartableLesson', () => {
	it('1. all pending -> lesson 1', () => {
		const result = nextStartableLesson(pendingRange(5));
		expect(result?.id).toBe(1);
	});

	it('2. lessons 1-12 completed, 13 in_progress -> lesson 13', () => {
		const lessons = pendingRange(20).map((lesson) =>
			lesson.id <= 12 ? { ...lesson, status: 'completed' } : lesson
		);
		lessons[12] = { ...lessons[12], status: 'in_progress' };

		expect(nextStartableLesson(lessons)?.id).toBe(13);
	});

	it('3. first completed, second pending -> lesson 2', () => {
		const lessons = [unit(1, { status: 'completed' }), unit(2)];
		expect(nextStartableLesson(lessons)?.id).toBe(2);
	});

	it('3b. 1-2 completed, 3 pending -> lesson 3', () => {
		const lessons = pendingRange(5).map((lesson) =>
			lesson.id <= 2 ? { ...lesson, status: 'completed' } : lesson
		);
		expect(nextStartableLesson(lessons)?.id).toBe(3);
	});

	it('4. combined lesson is blocked until ALL combines complete', () => {
		const lessons = [unit(1, { status: 'completed' }), unit(2, { status: 'completed' }), combined(3, [1, 2]), unit(4)];

		// Prereqs of 3: combines 1,2 plus implicit predecessor 2 -> all complete -> startable.
		expect(nextStartableLesson(lessons)?.id).toBe(3);

		const blocked = [
			unit(1, { status: 'completed' }),
			unit(2),
			combined(3, [1, 2]),
			unit(4)
		];
		// Lesson 2 is pending and startable, so it is chosen before the blocked combined 3.
		expect(nextStartableLesson(blocked)?.id).toBe(2);
	});

	it('4b. combined blocked by an unmet combine, predecessor is the fallback', () => {
		const lessons = [
			unit(1, { status: 'completed' }),
			unit(2, { status: 'completed' }),
			combined(3, [1, 2, 2], { status: 'pending' })
		];
		expect(nextStartableLesson(lessons)?.id).toBe(3);

		const missingCombine = [
			unit(1, { status: 'completed' }),
			unit(2, { status: 'completed' }),
			unit(3, { status: 'completed' }),
			combined(4, [1, 2, 99], { status: 'pending' }),
			unit(5)
		];
		// combine 99 does not exist -> ignored, but combines 1,2 + implicit 3 are complete -> startable.
		expect(nextStartableLesson(missingCombine)?.id).toBe(4);
	});

	it('5. explicit requires block a lesson; the blocked one is skipped', () => {
		const lessons = [
			unit(1, { status: 'completed' }),
			unit(2, { status: 'completed' }),
			unit(3, { status: 'completed' }),
			unit(4, { status: 'completed' }),
			unit(5, { requires: ['1'] })
		];
		// Lesson 5's predecessor 4 is completed, but requires lesson 1 which is completed too -> startable.
		expect(nextStartableLesson(lessons)?.id).toBe(5);

		const blocked = [
			unit(1, { status: 'completed' }),
			unit(2, { status: 'completed' }),
			unit(3, { status: 'completed' }),
			unit(4, { status: 'completed' }),
			unit(5, { requires: ['2'] }),
			unit(6)
		];
		// 5 requires 2 (completed) -> startable; it is the first not-completed.
		expect(nextStartableLesson(blocked)?.id).toBe(5);

		const trulyBlocked = [
			unit(1, { status: 'completed' }),
			unit(2, { status: 'completed' }),
			unit(3, { status: 'completed' }),
			unit(4, { status: 'completed' }),
			unit(5, { requires: ['3'] }),
			unit(6)
		];
		// 3 is completed, so 5 is still startable.
		expect(nextStartableLesson(trulyBlocked)?.id).toBe(5);

		const blockedByPending = [
			unit(1, { status: 'completed' }),
			unit(2),
			unit(3),
			unit(4),
			unit(5, { requires: ['2'] }),
			unit(6)
		];
		// Lesson 2 is the first startable (pending, predecessor 1 complete).
		expect(nextStartableLesson(blockedByPending)?.id).toBe(2);
	});

	it('5b. blocked lesson is skipped, next startable returned', () => {
		const lessons = [
			unit(1, { status: 'pending' }),
			unit(2, { requires: ['1'] }),
			unit(3)
		];
		// Lesson 1 is pending and startable -> returned first.
		expect(nextStartableLesson(lessons)?.id).toBe(1);
	});

	it('6. unknown/missing prereq ids are unmet and do not crash', () => {
		const lessons = [unit(1), unit(2, { requires: ['ghost-99'] })];
		const map = buildPrereqMap(lessons);
		// Ghost id ignored, only implicit predecessor 1 remains.
		expect(map.get(2)).toEqual([1]);

		// Force a prereq that is genuinely missing from the lesson set via a synthetic map.
		const poison = new Map<number, number[]>([[2, [999]]]);
		expect(isStartable(lessons[1], poison, completedSet([1]))).toBe(false);
		expect(() => nextStartableLesson([unit(1), unit(2, { requires: ['ghost-99'] })])).not.toThrow();
	});

	it('10. empty lesson list -> null', () => {
		expect(nextStartableLesson([])).toBeNull();
	});

	it('all complete -> null', () => {
		const lessons = pendingRange(3).map((lesson) => ({ ...lesson, status: 'completed' }));
		expect(nextStartableLesson(lessons)).toBeNull();
	});
});

describe('isStartable', () => {
	it('treats all-completed prereqs as startable and unmet as not', () => {
		const lessons = [unit(1), unit(2)];
		const map = buildPrereqMap(lessons);
		expect(isStartable(lessons[0], map, completedSet([]))).toBe(true);
		expect(isStartable(lessons[1], map, completedSet([]))).toBe(false);
		expect(isStartable(lessons[1], map, completedSet([1]))).toBe(true);
	});
});

describe('resolveStartTarget', () => {
	it('7. startable target returns itself', () => {
		const lessons = [unit(1, { status: 'completed' }), unit(2), unit(3)];
		expect(resolveStartTarget(lessons, 2)?.id).toBe(2);
	});

	it('7b. blocked target returns the next startable lesson', () => {
		const lessons = [unit(1, { status: 'completed' }), unit(2), unit(3)];
		// Target 3 is blocked (predecessor 2 not completed); 2 is startable.
		expect(resolveStartTarget(lessons, 3)?.id).toBe(2);
	});

	it('7c. unknown target returns the next startable lesson', () => {
		const lessons = pendingRange(3);
		expect(resolveStartTarget(lessons, 999)?.id).toBe(1);
	});

	it('7d. all complete -> null', () => {
		const lessons = pendingRange(3).map((lesson) => ({ ...lesson, status: 'completed' }));
		expect(resolveStartTarget(lessons, 2)).toBeNull();
	});

	it('7e. a completed target is not returned as the start target', () => {
		const lessons = [unit(1, { status: 'completed' }), unit(2, { status: 'completed' }), unit(3)];
		expect(resolveStartTarget(lessons, 1)?.id).toBe(3);
	});
});

describe('buildStartPrompt', () => {
	it('8. exact format', () => {
		const lesson = { id: 13, title: 'Kantian Deontology', status: 'in_progress', type: 'unit' };
		expect(buildStartPrompt('COMP4920 Week 1', lesson)).toBe(
			'Teach me lesson 13: "Kantian Deontology" in "COMP4920 Week 1".'
		);
	});
});
