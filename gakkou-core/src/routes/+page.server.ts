import type { PageServerLoad } from './$types';
import { listApps, listPracticeModules, readPracticeState } from '$lib';
import { listCurricula, readCurriculum } from '$lib/server/state';
import { loadWidgetsConfig } from '$lib/widgets/config';
import { resolveWidgetDescriptors } from '$lib/widgets/registry';
import type {
	WidgetAssignment,
	WidgetContext,
	WidgetCurriculum,
	WidgetLesson,
	WidgetPracticeModule
} from '$lib/widgets/manifest';

function utcToday(): string {
	const now = new Date();
	const y = now.getUTCFullYear();
	const m = String(now.getUTCMonth() + 1).padStart(2, '0');
	const d = String(now.getUTCDate()).padStart(2, '0');
	return `${y}-${m}-${d}`;
}

function readDeadline(curriculum: any): string | null {
	const pace = curriculum?.pace;
	if (pace && pace.type === 'deadline' && typeof pace.deadline === 'string') {
		return pace.deadline;
	}
	return null;
}

async function readWidgetPractice(id: string): Promise<WidgetPracticeModule[]> {
	try {
		const { modules } = await listPracticeModules(id);
		if (modules.length === 0) return [];
		const state = await readPracticeState(id);
		return [...modules]
			.sort((a, b) => a.order - b.order)
			.map((module) => {
				const entry = state?.modules?.[module.id];
				return {
					id: module.id,
					title: module.title,
					status: entry?.status ?? 'not_started',
					streak: entry?.streak ?? 0,
					bestStreak: entry?.bestStreak ?? 0,
					attempts: entry?.attempts ?? 0,
					masteryThreshold: module.masteryThreshold ?? entry?.masteryThreshold ?? 0
				};
			});
	} catch {
		return [];
	}
}

function readWidgetCurriculum(id: string, name: string, curriculum: any): WidgetCurriculum {
	const rawLessons = Array.isArray(curriculum?.lessons) ? curriculum.lessons : [];
	const lessons: WidgetLesson[] = rawLessons.map((lesson: any) => ({
		id: typeof lesson.id === 'number' ? lesson.id : Number(lesson.id),
		title: typeof lesson.title === 'string' ? lesson.title : '',
		status: typeof lesson.status === 'string' ? lesson.status : 'pending',
		type: typeof lesson.type === 'string' ? lesson.type : 'unit',
		combines: Array.isArray(lesson.combines) ? lesson.combines : [],
		requires: Array.isArray(lesson.requires) ? lesson.requires : [],
		core_idea: typeof lesson.core_idea === 'string' ? lesson.core_idea : ''
	}));
	const rawAssignments = Array.isArray(curriculum?.assignments) ? curriculum.assignments : [];
	const assignments: WidgetAssignment[] = rawAssignments.map((assignment: any) => ({
		id: typeof assignment.id === 'number' ? assignment.id : Number(assignment.id),
		title: typeof assignment.title === 'string' ? assignment.title : '',
		status: typeof assignment.status === 'string' ? assignment.status : 'locked',
		triggerLessons: Array.isArray(assignment.trigger_lessons)
			? assignment.trigger_lessons.map((value: any) => Number(value))
			: [],
		score: typeof assignment.score === 'string' ? assignment.score : null
	}));
	return {
		id,
		name,
		deadline: readDeadline(curriculum),
		archived: curriculum?.archived === true,
		lessons,
		assignments
	};
}

export const load: PageServerLoad = async () => {
	const summaries = await listCurricula();

	const curricula = await Promise.all(
		summaries.map(async (summary): Promise<WidgetCurriculum> => {
			let curriculum: any;
			try {
				curriculum = await readCurriculum(summary.id);
			} catch {
				curriculum = null;
			}
			const widgetCurriculum = readWidgetCurriculum(summary.id, summary.name, curriculum);
			const practice = await readWidgetPractice(summary.id);
			return practice.length > 0 ? { ...widgetCurriculum, practice } : widgetCurriculum;
		})
	);

	const apps = await listApps();

	const context: WidgetContext = {
		today: utcToday(),
		apps: apps.map((app) => ({
			id: app.id,
			name: app.name,
			...(app.icon ? { icon: app.icon } : {}),
			...(app.default ? { default: app.default } : {}),
			...(app.description ? { description: app.description } : {})
		})),
		curricula
	};

	const widgets = await resolveWidgetDescriptors(await loadWidgetsConfig());

	return {
		today: context.today,
		apps: context.apps,
		curricula: context.curricula,
		widgets
	};
};
