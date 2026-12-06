import type { PageServerLoad } from './$types';
import { listCurricula, readCurriculum } from '$lib/server/state';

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

interface CurriculumInput {
	id: string;
	name: string;
	deadline: string | null;
	archived: boolean;
	lessons: { id: number; title: string; status: string }[];
}

export const load: PageServerLoad = async () => {
	const summaries = await listCurricula();

	const inputs = await Promise.all(
		summaries.map(async (summary): Promise<CurriculumInput> => {
			let curriculum: any;
			try {
				curriculum = await readCurriculum(summary.id);
			} catch {
				curriculum = null;
			}

			const rawLessons = Array.isArray(curriculum?.lessons) ? curriculum.lessons : [];
			const lessons = rawLessons.map((lesson: any) => ({
				id: typeof lesson.id === 'number' ? lesson.id : Number(lesson.id),
				title: typeof lesson.title === 'string' ? lesson.title : '',
				status: typeof lesson.status === 'string' ? lesson.status : 'pending'
			}));

			return {
				id: summary.id,
				name: summary.name,
				deadline: readDeadline(curriculum),
				archived: curriculum?.archived === true,
				lessons
			};
		})
	);

	return {
		inputs,
		today: utcToday(),
		curricula: summaries.map((summary, i) => ({
			id: summary.id,
			name: summary.name,
			lessonsCompleted: summary.lessonsCompleted,
			lessonsTotal: summary.lessonsTotal,
			deadline: inputs[i].deadline,
			archived: inputs[i].archived
		}))
	};
};
