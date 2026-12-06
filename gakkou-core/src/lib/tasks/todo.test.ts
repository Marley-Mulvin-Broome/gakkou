import { describe, it, expect } from 'vitest';
import {
	buildTodoList,
	buildLessonPrompt,
	buildAssignmentPrompt,
	DUE_SOON_DAYS,
	type TodoCurriculum,
	type TodoLesson,
	type TodoAssignment,
	type TodoTask
} from './todo';

const TODAY = '2026-10-01';

function lesson(id: number, overrides: Partial<TodoLesson> = {}): TodoLesson {
	return {
		id,
		title: `Lesson ${id}`,
		status: 'pending',
		type: 'unit',
		...overrides
	};
}

function assignment(id: number, overrides: Partial<TodoAssignment> = {}): TodoAssignment {
	return {
		id,
		title: `Assignment ${id}`,
		status: 'available',
		...overrides
	};
}

function curriculum(overrides: Partial<TodoCurriculum> = {}): TodoCurriculum {
	return {
		id: 'c1',
		name: 'Curriculum 1',
		deadline: null,
		archived: false,
		lessons: [],
		assignments: [],
		...overrides
	};
}

function ids(tasks: TodoTask[]): string[] {
	return tasks.map((task) => task.id);
}

describe('buildTodoList', () => {
	it('1. empty input -> []', () => {
		expect(buildTodoList([], TODAY)).toEqual([]);
	});

	it('2. archived curriculum excluded entirely', () => {
		const archived = curriculum({
			id: 'arch',
			archived: true,
			deadline: '2026-09-01',
			lessons: [lesson(1, { status: 'in_progress' })],
			assignments: [assignment(1, { status: 'available' })]
		});
		expect(buildTodoList([archived], TODAY)).toEqual([]);
	});

	it('3. in-progress ranks above an overdue item (tier 0)', () => {
		const c = curriculum({
			id: 'c',
			deadline: '2026-09-28',
			lessons: [lesson(1, { status: 'completed' }), lesson(2), lesson(3, { status: 'in_progress' })]
		});
		const tasks = buildTodoList([c], TODAY);
		expect(ids(tasks)).toEqual(['c:lesson:3', 'c:lesson:2']);
		expect(tasks[0].reason).toBe('In progress');
		expect(tasks[1].overdue).toBe(true);
		expect(tasks[1].reason).toBe('Overdue by 3 days');
	});

	it('4. overdue ranks above due-soon, startable lessons and available assignments', () => {
		const overdue = curriculum({
			id: 'overdue',
			deadline: '2026-09-28',
			lessons: [lesson(1)]
		});
		const soon = curriculum({
			id: 'soon',
			deadline: '2026-10-03',
			lessons: [lesson(1)]
		});
		const none = curriculum({
			id: 'none',
			deadline: null,
			lessons: [lesson(1)],
			assignments: [assignment(1)]
		});
		const tasks = buildTodoList([overdue, soon, none], TODAY);
		expect(ids(tasks)).toEqual([
			'overdue:lesson:1',
			'soon:lesson:1',
			'none:lesson:1',
			'none:assignment:1'
		]);
		expect(tasks.map((task) => task.reason)).toEqual([
			'Overdue by 3 days',
			'Due in 2 days',
			'Next up',
			'Assignment available'
		]);
	});

	it('5. due-soon boundaries: today, +7, +8 and overdue', () => {
		const mk = (id: string, deadline: string) =>
			curriculum({ id, name: id, deadline, lessons: [lesson(1)] });

		const todayTasks = buildTodoList([mk('today', TODAY)], TODAY);
		expect(todayTasks[0].dueSoon).toBe(true);
		expect(todayTasks[0].overdue).toBe(false);
		expect(todayTasks[0].daysUntilDeadline).toBe(0);
		expect(todayTasks[0].reason).toBe('Due today');

		const plus7 = buildTodoList([mk('plus7', '2026-10-08')], TODAY);
		expect(plus7[0].dueSoon).toBe(true);
		expect(plus7[0].daysUntilDeadline).toBe(DUE_SOON_DAYS);
		expect(plus7[0].reason).toBe('Due in 7 days');

		const plus8 = buildTodoList([mk('plus8', '2026-10-09')], TODAY);
		expect(plus8[0].dueSoon).toBe(false);
		expect(plus8[0].overdue).toBe(false);
		expect(plus8[0].daysUntilDeadline).toBe(8);
		expect(plus8[0].reason).toBe('Next up');

		const past = buildTodoList([mk('past', '2026-09-30')], TODAY);
		expect(past[0].overdue).toBe(true);
		expect(past[0].dueSoon).toBe(false);
		expect(past[0].daysUntilDeadline).toBe(-1);
		expect(past[0].reason).toBe('Overdue by 1 day');
	});

	it('6. lessons: only in_progress or startable included, blocked pending excluded', () => {
		const c = curriculum({
			id: 'c',
			lessons: [
				lesson(1, { status: 'completed' }),
				lesson(2),
				lesson(3),
				lesson(4, { status: 'completed' }),
				lesson(5)
			]
		});
		const tasks = buildTodoList([c], TODAY);
		// 2 is startable; 3 is blocked by 2; 5 is startable (predecessor 4 completed).
		expect(ids(tasks)).toEqual(['c:lesson:2', 'c:lesson:5']);

		const blocked = curriculum({
			id: 'b',
			lessons: [lesson(1), lesson(2), lesson(3, { status: 'in_progress' })]
		});
		// 1 startable, 2 blocked, 3 in_progress -> all three are actionable.
		expect(ids(buildTodoList([blocked], TODAY))).toEqual([
			'b:lesson:3',
			'b:lesson:1'
		]);
	});

	it('7. assignments: available + in_progress included, locked + completed excluded', () => {
		const c = curriculum({
			id: 'c',
			assignments: [
				assignment(1, { status: 'available' }),
				assignment(2, { status: 'in_progress' }),
				assignment(3, { status: 'locked' }),
				assignment(4, { status: 'completed' })
			]
		});
		const tasks = buildTodoList([c], TODAY);
		expect(ids(tasks)).toEqual(['c:assignment:2', 'c:assignment:1']);
		expect(tasks[0].reason).toBe('In progress');
		expect(tasks[1].reason).toBe('Assignment available');
	});

	it('8. mixed realistic set -> exact ranked order', () => {
		const math = curriculum({
			id: 'math-intro',
			name: 'Intro to Calculus & Linear Algebra',
			deadline: '2026-09-20',
			lessons: [
				...Array.from({ length: 9 }, (_, i) => lesson(i + 1, { status: 'completed' })),
				lesson(10, { status: 'in_progress' })
			],
			assignments: [
				...Array.from({ length: 7 }, (_, i) => assignment(i + 1, { status: 'completed' })),
				assignment(8, { status: 'in_progress' }),
				assignment(9, { status: 'available' }),
				assignment(10, { status: 'locked' })
			]
		});
		const comp = curriculum({
			id: 'comp4920-w1',
			name: 'COMP4920 Week 1',
			deadline: '2026-10-07',
			lessons: [
				...Array.from({ length: 16 }, (_, i) => lesson(i + 1, { status: 'completed' })),
				lesson(17, { status: 'in_progress' }),
				...Array.from({ length: 15 }, (_, i) => lesson(i + 18))
			],
			assignments: []
		});

		expect(ids(buildTodoList([math, comp], TODAY))).toEqual([
			'math-intro:lesson:10',
			'math-intro:assignment:8',
			'comp4920-w1:lesson:17',
			'math-intro:assignment:9'
		]);
	});

	it('9. deterministic tie-break: curriculum order, then kind, then itemId', () => {
		const build = (id: string) =>
			curriculum({
				id,
				name: id,
				lessons: [
					lesson(1, { status: 'completed' }),
					lesson(2),
					lesson(3, { status: 'completed' }),
					lesson(4)
				]
			});
		const a = build('a');
		const b = build('b');
		expect(ids(buildTodoList([a, b], TODAY))).toEqual([
			'a:lesson:2',
			'a:lesson:4',
			'b:lesson:2',
			'b:lesson:4'
		]);

		const kind = curriculum({
			id: 'k',
			lessons: [lesson(5, { status: 'in_progress' })],
			assignments: [assignment(3, { status: 'in_progress' })]
		});
		// Same tier and deadline: lesson sorts before assignment despite itemId 3 < 5.
		expect(ids(buildTodoList([kind], TODAY))).toEqual(['k:lesson:5', 'k:assignment:3']);

		// Stable across repeated runs.
		expect(ids(buildTodoList([a, b], TODAY))).toEqual(ids(buildTodoList([a, b], TODAY)));
	});

	it('10. prompt builders produce exact strings', () => {
		expect(
			buildLessonPrompt('COMP4920 Week 1', {
				id: 13,
				title: 'Kantian Deontology',
				status: 'in_progress',
				type: 'unit'
			})
		).toBe('Teach me lesson 13: "Kantian Deontology" in "COMP4920 Week 1".');
		expect(
			buildAssignmentPrompt('Math', { id: 9, title: 'Drill 9: Vectors', status: 'available' })
		).toBe('Give me assignment 9: "Drill 9: Vectors" in "Math".');
	});

	it('11. task id format is curriculumId:kind:itemId', () => {
		const c = curriculum({
			id: 'math',
			lessons: [lesson(10, { status: 'in_progress' })],
			assignments: [assignment(8, { status: 'in_progress' })]
		});
		const tasks = buildTodoList([c], TODAY);
		expect(tasks[0].id).toBe('math:lesson:10');
		expect(tasks[1].id).toBe('math:assignment:8');
		expect(tasks[0].startPrompt).toBe('Teach me lesson 10: "Lesson 10" in "Curriculum 1".');
		expect(tasks[1].startPrompt).toBe(
			'Give me assignment 8: "Assignment 8" in "Curriculum 1".'
		);
	});

	it('12. no deadline -> daysUntilDeadline null and overdue/dueSoon false', () => {
		const c = curriculum({ id: 'c', deadline: null, lessons: [lesson(1)] });
		const [task] = buildTodoList([c], TODAY);
		expect(task.daysUntilDeadline).toBeNull();
		expect(task.overdue).toBe(false);
		expect(task.dueSoon).toBe(false);
		expect(task.reason).toBe('Next up');

		const invalid = curriculum({ id: 'i', deadline: 'not-a-date', lessons: [lesson(1)] });
		const [badTask] = buildTodoList([invalid], TODAY);
		expect(badTask.daysUntilDeadline).toBeNull();
		expect(badTask.overdue).toBe(false);
		expect(badTask.dueSoon).toBe(false);
	});
});
