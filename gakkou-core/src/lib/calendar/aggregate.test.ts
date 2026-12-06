import { describe, it, expect } from 'vitest';
import type { ScheduleLesson } from './schedule';
import { buildAggregate, type AggregateInput } from './aggregate';

const TODAY = '2026-10-01';

function lessons(count: number, status = 'pending', startId = 1): ScheduleLesson[] {
	return Array.from({ length: count }, (_, i) => ({
		id: startId + i,
		title: `Lesson ${startId + i}`,
		status
	}));
}

function input(overrides: Partial<AggregateInput> = {}): AggregateInput {
	return {
		id: 'c1',
		name: 'Curriculum 1',
		deadline: null,
		lessons: [],
		...overrides
	};
}

function itemKeys(aggregate: ReturnType<typeof buildAggregate>): string[] {
	return aggregate.days.flatMap((day) =>
		day.items.map((item) => `${item.date}:${item.curriculumId}:${item.lesson.id}`)
	);
}

describe('buildAggregate', () => {
	it('1. empty input -> everything empty, totalRemaining 0', () => {
		const aggregate = buildAggregate([], TODAY);
		expect(aggregate.days).toEqual([]);
		expect(aggregate.scheduled).toEqual([]);
		expect(aggregate.overdue).toEqual([]);
		expect(aggregate.dueSoon).toEqual([]);
		expect(aggregate.noDeadline).toEqual([]);
		expect(aggregate.archivedCount).toBe(0);
		expect(aggregate.totalRemaining).toBe(0);
	});

	it('2. future deadline -> lessons scheduled, no overdue/dueSoon', () => {
		const aggregate = buildAggregate(
			[input({ id: 'a', name: 'A', deadline: '2026-10-11', lessons: lessons(6) })],
			TODAY
		);

		expect(aggregate.scheduled).toHaveLength(1);
		expect(aggregate.scheduled[0].id).toBe('a');
		expect(aggregate.scheduled[0].remaining).toBe(6);
		expect(aggregate.scheduled[0].deadlinePassed).toBe(false);
		expect(aggregate.scheduled[0].dueSoon).toBe(false);
		expect(aggregate.scheduled[0].allComplete).toBe(false);
		expect(aggregate.overdue).toEqual([]);
		expect(aggregate.dueSoon).toEqual([]);
		expect(aggregate.noDeadline).toEqual([]);

		// All 6 lessons appear on the merged calendar.
		const items = aggregate.days.flatMap((day) => day.items);
		expect(items).toHaveLength(6);
		for (const item of items) {
			expect(item.curriculumId).toBe('a');
			expect(item.curriculumName).toBe('A');
			expect(item.date >= TODAY).toBe(true);
			expect(item.date <= '2026-10-11').toBe(true);
		}
	});

	it('3. overdue -> in overdue, not placed on merged calendar', () => {
		const aggregate = buildAggregate(
			[input({ id: 'a', name: 'A', deadline: '2026-09-26', lessons: lessons(3) })],
			TODAY
		);

		expect(aggregate.overdue).toHaveLength(1);
		const overdue = aggregate.overdue[0];
		expect(overdue.id).toBe('a');
		expect(overdue.deadlinePassed).toBe(true);
		expect(overdue.daysUntilDeadline).toBe(-5);
		expect(overdue.remaining).toBe(3);
		expect(overdue.dueSoon).toBe(false);
		expect(overdue.allComplete).toBe(false);
		expect(aggregate.dueSoon).toEqual([]);
		// Overdue items are represented by the banner only.
		expect(aggregate.days).toEqual([]);
	});

	it('4. overdue deadline but all lessons complete -> not overdue', () => {
		const aggregate = buildAggregate(
			[input({ id: 'a', name: 'A', deadline: '2026-09-26', lessons: lessons(3, 'completed') })],
			TODAY
		);

		expect(aggregate.overdue).toEqual([]);
		expect(aggregate.scheduled).toHaveLength(1);
		expect(aggregate.scheduled[0].allComplete).toBe(true);
		expect(aggregate.scheduled[0].remaining).toBe(0);
		expect(aggregate.totalRemaining).toBe(0);
	});

	it('5a. deadline === today -> dueSoon with 0 days', () => {
		const aggregate = buildAggregate(
			[input({ id: 'a', name: 'A', deadline: TODAY, lessons: lessons(2) })],
			TODAY
		);
		expect(aggregate.dueSoon).toHaveLength(1);
		expect(aggregate.overdue).toEqual([]);
		expect(aggregate.scheduled[0].daysUntilDeadline).toBe(0);
		expect(aggregate.scheduled[0].daysAvailable).toBe(1);
	});

	it('5b. deadline === today + 7 -> dueSoon', () => {
		const aggregate = buildAggregate(
			[input({ id: 'a', name: 'A', deadline: '2026-10-08', lessons: lessons(2) })],
			TODAY
		);
		expect(aggregate.dueSoon).toHaveLength(1);
		expect(aggregate.overdue).toEqual([]);
	});

	it('5c. deadline === today + 8 -> not dueSoon', () => {
		const aggregate = buildAggregate(
			[input({ id: 'a', name: 'A', deadline: '2026-10-09', lessons: lessons(2) })],
			TODAY
		);
		expect(aggregate.dueSoon).toEqual([]);
		expect(aggregate.overdue).toEqual([]);
	});

	it('5d. deadline === today - 1 with remaining -> overdue, not dueSoon', () => {
		const aggregate = buildAggregate(
			[input({ id: 'a', name: 'A', deadline: '2026-09-30', lessons: lessons(2) })],
			TODAY
		);
		expect(aggregate.overdue).toHaveLength(1);
		expect(aggregate.dueSoon).toEqual([]);
		expect(aggregate.scheduled[0].daysUntilDeadline).toBe(-1);
	});

	it('6. null deadline -> noDeadline, not scheduled', () => {
		const aggregate = buildAggregate([input({ id: 'a', name: 'A', deadline: null })], TODAY);
		expect(aggregate.noDeadline).toEqual([{ id: 'a', name: 'A' }]);
		expect(aggregate.scheduled).toEqual([]);
		expect(aggregate.days).toEqual([]);
	});

	it('7. archived -> excluded entirely and counted', () => {
		const aggregate = buildAggregate(
			[
				input({
					id: 'a',
					name: 'A',
					deadline: '2026-10-11',
					lessons: lessons(3),
					archived: true
				}),
				input({ id: 'b', name: 'B', deadline: null, archived: true }),
				input({ id: 'c', name: 'C', deadline: null })
			],
			TODAY
		);
		expect(aggregate.archivedCount).toBe(2);
		expect(aggregate.noDeadline).toEqual([{ id: 'c', name: 'C' }]);
		expect(aggregate.scheduled).toEqual([]);
		expect(aggregate.days).toEqual([]);
	});

	it('8. multiple curricula on the same day -> merged, counts sum, ids/names kept', () => {
		const aggregate = buildAggregate(
			[
				input({ id: 'a', name: 'Alpha', deadline: '2026-10-03', lessons: lessons(1, 'pending', 1) }),
				input({ id: 'b', name: 'Beta', deadline: '2026-10-03', lessons: lessons(1, 'pending', 10) })
			],
			TODAY
		);

		const today = aggregate.days[0];
		expect(today.date).toBe(TODAY);
		expect(today.count).toBe(2);
		expect(today.items.map((item) => item.curriculumId).sort()).toEqual(['a', 'b']);
		expect(today.items.map((item) => item.curriculumName).sort()).toEqual(['Alpha', 'Beta']);
		for (const item of today.items) {
			const expectedName = item.curriculumId === 'a' ? 'Alpha' : 'Beta';
			expect(item.curriculumName).toBe(expectedName);
		}

		const totalItems = aggregate.days.reduce((sum, day) => sum + day.count, 0);
		expect(totalItems).toBe(2);
	});

	it('9. completed lessons are never placed and do not count toward remaining', () => {
		const aggregate = buildAggregate(
			[
				input({
					id: 'a',
					name: 'A',
					deadline: '2026-10-05',
					lessons: [
						{ id: 1, title: 'done', status: 'completed' },
						{ id: 2, title: 'todo', status: 'pending' },
						{ id: 3, title: 'wip', status: 'in_progress' },
						{ id: 4, title: 'done too', status: 'completed' }
					]
				})
			],
			TODAY
		);

		expect(aggregate.scheduled[0].remaining).toBe(2);
		const ids = aggregate.days.flatMap((day) => day.items.map((item) => item.lesson.id));
		expect(ids).toEqual([2, 3]);
		expect(ids).not.toContain(1);
		expect(ids).not.toContain(4);
	});

	it('10. merge span runs today..max(deadline) inclusive and chronologically', () => {
		const aggregate = buildAggregate(
			[
				input({ id: 'a', name: 'A', deadline: '2026-10-04', lessons: lessons(1, 'pending', 1) }),
				input({ id: 'b', name: 'B', deadline: '2026-10-11', lessons: lessons(1, 'pending', 10) })
			],
			TODAY
		);

		expect(aggregate.days).toHaveLength(11);
		expect(aggregate.days[0].date).toBe(TODAY);
		expect(aggregate.days[10].date).toBe('2026-10-11');
		for (let i = 1; i < aggregate.days.length; i++) {
			expect(aggregate.days[i].date > aggregate.days[i - 1].date).toBe(true);
		}
		// Every calendar day present in order, gap-free.
		const expected = Array.from({ length: 11 }, (_, i) => {
			const d = new Date(Date.UTC(2026, 9, 1 + i));
			return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(
				d.getUTCDate()
			).padStart(2, '0')}`;
		});
		expect(aggregate.days.map((day) => day.date)).toEqual(expected);
	});

	it('11. totalRemaining sums remaining across scheduled curricula', () => {
		const aggregate = buildAggregate(
			[
				input({ id: 'a', name: 'A', deadline: '2026-10-11', lessons: lessons(4) }),
				input({ id: 'b', name: 'B', deadline: '2026-09-20', lessons: lessons(3, 'completed', 10) }),
				input({ id: 'c', name: 'C', deadline: '2026-09-25', lessons: lessons(2, 'pending', 20) }),
				input({ id: 'd', name: 'D', deadline: null, lessons: lessons(5, 'pending', 30) })
			],
			TODAY
		);
		// a: 4 remaining, b: 0, c: 2 (overdue, still counted), d: no deadline (excluded).
		expect(aggregate.totalRemaining).toBe(6);
	});

	it('12. mixed realistic set -> banner lists correct', () => {
		const aggregate = buildAggregate(
			[
				input({ id: 'overdue', name: 'Overdue', deadline: '2026-09-20', lessons: lessons(3) }),
				input({ id: 'soon', name: 'Due Soon', deadline: '2026-10-07', lessons: lessons(5, 'pending', 10) }),
				input({ id: 'none', name: 'No Deadline', deadline: null, lessons: lessons(2, 'pending', 20) }),
				input({
					id: 'complete',
					name: 'All Complete',
					deadline: '2026-10-15',
					lessons: lessons(4, 'completed', 30)
				})
			],
			TODAY
		);

		expect(aggregate.overdue.map((c) => c.id)).toEqual(['overdue']);
		expect(aggregate.dueSoon.map((c) => c.id)).toEqual(['soon']);
		expect(aggregate.noDeadline).toEqual([{ id: 'none', name: 'No Deadline' }]);
		// scheduled includes overdue + due soon + all-complete (3).
		expect(aggregate.scheduled.map((c) => c.id)).toEqual(['overdue', 'soon', 'complete']);
		expect(aggregate.totalRemaining).toBe(8);
		// Only the due-soon and complete curricula place items (overdue does not).
		expect(aggregate.days.flatMap((day) => day.items).every((item) => item.curriculumId !== 'overdue')).toBe(
			true
		);
	});

	it('13. invalid deadline string -> treated as no deadline', () => {
		const aggregate = buildAggregate(
			[
				input({ id: 'a', name: 'A', deadline: 'not-a-date' }),
				input({ id: 'b', name: 'B', deadline: '2026-02-30' })
			],
			TODAY
		);
		expect(aggregate.noDeadline.map((c) => c.id)).toEqual(['a', 'b']);
		expect(aggregate.scheduled).toEqual([]);
	});
});
