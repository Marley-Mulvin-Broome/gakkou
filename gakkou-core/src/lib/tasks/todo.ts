import { buildPrereqMap, isStartable, buildStartPrompt, type PlanLesson } from '../lessons/startable';
import { isIsoDate, daysBetween } from '../calendar/schedule';

export type TodoKind = 'lesson' | 'assignment';

export interface TodoLesson {
	id: number;
	title: string;
	status: string;
	type: string;
	combines?: number[];
	requires?: string[];
}

export interface TodoAssignment {
	id: number;
	title: string;
	status: string;
	triggerLessons?: number[];
}

export interface TodoCurriculum {
	id: string;
	name: string;
	deadline: string | null;
	archived: boolean;
	lessons: TodoLesson[];
	assignments: TodoAssignment[];
}

export interface TodoTask {
	id: string;
	kind: TodoKind;
	itemId: number;
	title: string;
	curriculumId: string;
	curriculumName: string;
	status: string;
	deadline: string | null;
	daysUntilDeadline: number | null;
	overdue: boolean;
	dueSoon: boolean;
	reason: string;
	startPrompt: string;
}

export const DUE_SOON_DAYS = 7;

export function buildLessonPrompt(curriculumName: string, lesson: TodoLesson): string {
	return buildStartPrompt(curriculumName, lesson);
}

export function buildAssignmentPrompt(curriculumName: string, assignment: TodoAssignment): string {
	return `Give me assignment ${assignment.id}: "${assignment.title}" in "${curriculumName}".`;
}

function plural(n: number): string {
	return n === 1 ? 'day' : 'days';
}

function reasonFor(task: {
	status: string;
	overdue: boolean;
	dueSoon: boolean;
	daysUntilDeadline: number | null;
	kind: TodoKind;
}): string {
	if (task.status === 'in_progress') return 'In progress';
	if (task.overdue) return `Overdue by ${-task.daysUntilDeadline!} ${plural(-task.daysUntilDeadline!)}`;
	if (task.dueSoon) {
		const n = task.daysUntilDeadline!;
		return n === 0 ? 'Due today' : `Due in ${n} ${plural(n)}`;
	}
	if (task.kind === 'lesson') return 'Next up';
	return 'Assignment available';
}

interface DeadlineInfo {
	deadline: string | null;
	daysUntilDeadline: number | null;
	overdue: boolean;
	dueSoon: boolean;
}

function deadlineInfo(deadline: string | null, today: string): DeadlineInfo {
	if (deadline === null || !isIsoDate(deadline) || !isIsoDate(today)) {
		return { deadline: null, daysUntilDeadline: null, overdue: false, dueSoon: false };
	}
	const daysUntilDeadline = daysBetween(today, deadline);
	const overdue = daysUntilDeadline < 0;
	const dueSoon = !overdue && daysUntilDeadline <= DUE_SOON_DAYS;
	return { deadline, daysUntilDeadline, overdue, dueSoon };
}

function tierOf(task: { kind: TodoKind; status: string; overdue: boolean; dueSoon: boolean }): number {
	if (task.status === 'in_progress') return 0;
	if (task.overdue) return 1;
	if (task.dueSoon) return 2;
	if (task.kind === 'lesson') return 3;
	return 4;
}

function kindRank(kind: TodoKind): number {
	return kind === 'lesson' ? 0 : 1;
}

function compareDueDate(a: number | null, b: number | null): number {
	if (a === b) return 0;
	if (a === null) return 1;
	if (b === null) return -1;
	return a - b;
}

export function buildTodoList(curricula: TodoCurriculum[], today: string): TodoTask[] {
	const tasks: (TodoTask & { _tier: number; _order: number })[] = [];

	for (let order = 0; order < curricula.length; order++) {
		const curriculum = curricula[order];
		if (curriculum.archived) continue;

		const info = deadlineInfo(curriculum.deadline, today);
		const lessons = Array.isArray(curriculum.lessons) ? curriculum.lessons : [];
		const assignments = Array.isArray(curriculum.assignments) ? curriculum.assignments : [];
		const prereqMap = buildPrereqMap(lessons as PlanLesson[]);
		const completed = new Set<number>(
			lessons.filter((lesson) => lesson.status === 'completed').map((lesson) => lesson.id)
		);

		const push = (task: Omit<TodoTask, 'reason'>) => {
			const full: Omit<TodoTask, 'reason'> = { ...task };
			const reason = reasonFor({
				status: full.status,
				overdue: full.overdue,
				dueSoon: full.dueSoon,
				daysUntilDeadline: full.daysUntilDeadline,
				kind: full.kind
			});
			const withReason: TodoTask = { ...full, reason };
			tasks.push({
				...withReason,
				_tier: tierOf(full),
				_order: order
			});
		};

		for (const lesson of lessons) {
			if (lesson.status === 'completed') continue;
			const startable = isStartable(lesson as PlanLesson, prereqMap, completed);
			if (lesson.status !== 'in_progress' && !startable) continue;
			push({
				id: `${curriculum.id}:lesson:${lesson.id}`,
				kind: 'lesson',
				itemId: lesson.id,
				title: lesson.title,
				curriculumId: curriculum.id,
				curriculumName: curriculum.name,
				status: lesson.status,
				deadline: info.deadline,
				daysUntilDeadline: info.daysUntilDeadline,
				overdue: info.overdue,
				dueSoon: info.dueSoon,
				startPrompt: buildLessonPrompt(curriculum.name, lesson)
			});
		}

		for (const assignment of assignments) {
			if (assignment.status !== 'available' && assignment.status !== 'in_progress') continue;
			push({
				id: `${curriculum.id}:assignment:${assignment.id}`,
				kind: 'assignment',
				itemId: assignment.id,
				title: assignment.title,
				curriculumId: curriculum.id,
				curriculumName: curriculum.name,
				status: assignment.status,
				deadline: info.deadline,
				daysUntilDeadline: info.daysUntilDeadline,
				overdue: info.overdue,
				dueSoon: info.dueSoon,
				startPrompt: buildAssignmentPrompt(curriculum.name, assignment)
			});
		}
	}

	tasks.sort((a, b) => {
		if (a._tier !== b._tier) return a._tier - b._tier;
		const byDeadline = compareDueDate(a.daysUntilDeadline, b.daysUntilDeadline);
		if (byDeadline !== 0) return byDeadline;
		if (a._order !== b._order) return a._order - b._order;
		const byKind = kindRank(a.kind) - kindRank(b.kind);
		if (byKind !== 0) return byKind;
		return a.itemId - b.itemId;
	});

	return tasks.map(({ _tier, _order, ...task }) => task);
}
