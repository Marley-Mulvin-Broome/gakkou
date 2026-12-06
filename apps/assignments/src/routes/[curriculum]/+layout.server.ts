import { error } from '@sveltejs/kit';
import type { LayoutServerLoad } from './$types';
import { readCurriculum } from '$lib/server/state';

const MS_PER_DAY = 86400000;

function parseUtcDate(value: unknown): Date | null {
	if (typeof value !== 'string' || value.trim().length === 0) return null;
	const parsed = new Date(`${value}T00:00:00Z`);
	if (Number.isNaN(parsed.getTime())) return null;
	return parsed;
}

function utcMidnightToday(): Date {
	const now = new Date();
	return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

function parseSetAtUtcMidnight(value: unknown): Date | null {
	if (typeof value !== 'string' || value.trim().length === 0) return null;
	const parsed = new Date(value);
	if (Number.isNaN(parsed.getTime())) return null;
	return new Date(Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate()));
}

export const load: LayoutServerLoad = async ({ params }) => {
	let state: any;
	try {
		state = await readCurriculum(params.curriculum);
	} catch {
		error(404, 'Curriculum not found');
	}

	const lessons = (Array.isArray(state.lessons) ? (state.lessons as any[]) : []).map(
		(lesson: any) =>
			({
				id: lesson.id,
				title: lesson.title,
				status: lesson.status
			}) as { id: number; title: string; status: string }
	);

	const assignments = (Array.isArray(state.assignments) ? (state.assignments as any[]) : []).map(
		(assignment: any) =>
			({
				id: assignment.id,
				title: assignment.title,
				status: assignment.status,
				trigger_lessons: assignment.trigger_lessons,
				score: assignment.score ?? null,
				completed_at: assignment.completed_at ?? null
			}) as {
				id: number;
				title: string;
				status: string;
				trigger_lessons: number[];
				score: string | null;
				completed_at: string | null;
			}
	);

	let paceSummary: {
		deadline: string;
		target: number;
		lessonsPerDayNeeded: number;
		onTrack: boolean;
		lessonsCompleted: number;
		lessonsTotal: number;
	} | null = null;

	const pace = state.pace;
	if (pace?.type === 'deadline') {
		const deadlineDate = parseUtcDate(pace.deadline);
		if (deadlineDate) {
			const lessonsCompleted = lessons.filter((lesson) => lesson.status === 'completed').length;
			const lessonsTotal = lessons.length;
			const remaining = lessonsTotal - lessonsCompleted;
			const daysUntilDeadline = Math.ceil(
				(deadlineDate.getTime() - utcMidnightToday().getTime()) / MS_PER_DAY
			);
			let lessonsPerDayNeeded: number;
			if (daysUntilDeadline <= 0) {
				lessonsPerDayNeeded = remaining;
			} else {
				lessonsPerDayNeeded = Math.round((remaining / Math.max(1, daysUntilDeadline)) * 10) / 10;
			}
			const setAtDate = parseSetAtUtcMidnight(pace.set_at);
			let daysElapsed = 0;
			if (setAtDate) {
				daysElapsed = Math.max(
					0,
					Math.round((utcMidnightToday().getTime() - setAtDate.getTime()) / MS_PER_DAY)
				);
			}
			const onTrack = lessonsCompleted >= lessonsPerDayNeeded * daysElapsed;
			paceSummary = {
				deadline: pace.deadline,
				target: pace.target,
				lessonsPerDayNeeded,
				onTrack,
				lessonsCompleted,
				lessonsTotal
			};
		}
	}

	return {
		curriculum: { id: state.id as string, name: state.name as string },
		lessons,
		assignments,
		paceSummary
	};
};
