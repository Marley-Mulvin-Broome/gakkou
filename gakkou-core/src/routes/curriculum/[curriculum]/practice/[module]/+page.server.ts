import type { PageServerLoad } from './$types';
import {
	listPracticeModules,
	loadQuestionType,
	generateQuestion,
	parseRunSeed,
	randomRunSeed,
	mixSeed
} from '$lib';
import type { GenerateState, QuestionComponent, QuestionUiKind } from '$lib/practice/questionTypes';

export interface SessionQuestion {
	index: number;
	prompt: string;
	seed: string;
	ui: QuestionUiKind;
	typeId: string;
	component?: QuestionComponent;
	options?: Array<{ text: string }>;
}

function pickQuestionTypes(questionTypes: string[], count: number): string[] {
	if (questionTypes.length === 0) throw new Error('module has no question types');
	const result: string[] = [];
	for (let i = 0; i < count; i++) {
		result.push(questionTypes[i % questionTypes.length]);
	}
	return result;
}

export const load: PageServerLoad = async ({ params, url }) => {
	const runSeed = parseRunSeed(url.searchParams.get('run')) ?? randomRunSeed();
	const nextRunSeed = randomRunSeed();

	const { modules } = await listPracticeModules(params.curriculum);
	const module = modules.find((m) => m.id === params.module);
	if (!module) {
		return {
			error: `Practice module '${params.module}' not found.`,
			module: null,
			questions: [],
			runSeed,
			nextRunSeed
		};
	}

	const typeIds = pickQuestionTypes(module.questionTypes, module.questionsPerRun);

	const stateByType: Record<string, GenerateState> = {};
	const questions: SessionQuestion[] = [];
	for (let i = 0; i < typeIds.length; i++) {
		const typeId = typeIds[i];
		const type = await loadQuestionType(typeId);
		const generated = await generateQuestion(type.modulePath, mixSeed(runSeed, i), {
			state: stateByType[typeId] ?? {}
		});
		if (generated.state) stateByType[typeId] = generated.state;
		questions.push({
			index: i,
			prompt: generated.prompt,
			seed: generated.seed,
			ui: type.manifest.ui,
			typeId,
			component: type.manifest.component,
			options: generated.options
		});
	}

	return {
		error: null,
		curriculumId: params.curriculum,
		module,
		questions,
		runSeed,
		nextRunSeed
	};
};
