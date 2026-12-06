import {
	isIsoDate,
	daysBetween,
	addDays,
	buildSchedule,
	type ScheduleLesson
} from './schedule';

export interface AggregateInput {
	id: string;
	name: string;
	deadline: string | null;
	archived?: boolean;
	lessons: ScheduleLesson[];
}

export interface AggregateItem {
	lesson: ScheduleLesson;
	date: string;
	curriculumId: string;
	curriculumName: string;
}

export interface AggregateDay {
	date: string;
	items: AggregateItem[];
	count: number;
}

export interface CurriculumSchedule {
	id: string;
	name: string;
	deadline: string;
	remaining: number;
	daysAvailable: number;
	daysUntilDeadline: number;
	deadlinePassed: boolean;
	dueSoon: boolean;
	allComplete: boolean;
}

export interface Aggregate {
	days: AggregateDay[];
	scheduled: CurriculumSchedule[];
	overdue: CurriculumSchedule[];
	dueSoon: CurriculumSchedule[];
	noDeadline: { id: string; name: string }[];
	archivedCount: number;
	totalRemaining: number;
}

const DUE_SOON_DAYS = 7;

/**
 * Aggregate per-curriculum schedules into one merged calendar.
 *
 * Overdue-placement behavior: a curriculum whose deadline has already passed
 * (and still has remaining lessons) is reported in `overdue` and counts toward
 * `totalRemaining`, but it contributes NO items to the merged `days` calendar.
 * The overdue banner is the single source of truth for those lessons.
 */
export function buildAggregate(inputs: AggregateInput[], today: string): Aggregate {
	let archivedCount = 0;
	const scheduled: CurriculumSchedule[] = [];
	const noDeadline: { id: string; name: string }[] = [];

	for (const input of inputs) {
		if (input.archived === true) {
			archivedCount += 1;
			continue;
		}

		const deadline = input.deadline;
		if (deadline === null || !isIsoDate(deadline)) {
			noDeadline.push({ id: input.id, name: input.name });
			continue;
		}

		const lessons = Array.isArray(input.lessons) ? input.lessons : [];
		const remaining = lessons.filter((lesson) => lesson.status !== 'completed').length;
		const daysUntilDeadline = daysBetween(today, deadline);
		const deadlinePassed = daysUntilDeadline < 0 && remaining > 0;
		const dueSoon =
			!deadlinePassed && daysUntilDeadline >= 0 && daysUntilDeadline <= DUE_SOON_DAYS && remaining > 0;
		const allComplete = remaining === 0;
		const daysAvailable =
			remaining > 0 ? Math.max(daysUntilDeadline + 1, 0) : daysUntilDeadline + 1;

		scheduled.push({
			id: input.id,
			name: input.name,
			deadline,
			remaining,
			daysAvailable,
			daysUntilDeadline,
			deadlinePassed,
			dueSoon,
			allComplete
		});
	}

	// The merged span runs today..max(deadline) over scheduled curricula whose
	// deadline is not in the past. Curricula with passed deadlines never place
	// items (see the behavior note above).
	const futureDeadlines = scheduled
		.map((curriculum) => curriculum.deadline)
		.filter((deadline) => daysBetween(today, deadline) >= 0);

	let days: AggregateDay[] = [];
	if (futureDeadlines.length > 0) {
		const maxDeadline = futureDeadlines.reduce((a, b) => (a > b ? a : b));
		const span = daysBetween(today, maxDeadline);

		const byDate = new Map<string, AggregateDay>();
		for (let i = 0; i <= span; i++) {
			const date = addDays(today, i);
			byDate.set(date, { date, items: [], count: 0 });
		}

		for (const input of inputs) {
			if (input.archived === true) continue;
			const deadline = input.deadline;
			if (deadline === null || !isIsoDate(deadline)) continue;

			const schedule = buildSchedule(input.lessons ?? [], today, deadline);
			for (const day of schedule.days) {
				const bucket = byDate.get(day.date);
				if (!bucket) continue;
				for (const item of day.items) {
					bucket.items.push({
						lesson: item.lesson,
						date: day.date,
						curriculumId: input.id,
						curriculumName: input.name
					});
					bucket.count += 1;
				}
			}
		}

		days = Array.from(byDate.values()).sort((a, b) =>
			a.date < b.date ? -1 : a.date > b.date ? 1 : 0
		);
	}

	const overdue = scheduled.filter((curriculum) => curriculum.deadlinePassed);
	const dueSoon = scheduled.filter((curriculum) => curriculum.dueSoon);
	const totalRemaining = scheduled.reduce((sum, curriculum) => sum + curriculum.remaining, 0);

	return {
		days,
		scheduled,
		overdue,
		dueSoon,
		noDeadline,
		archivedCount,
		totalRemaining
	};
}
