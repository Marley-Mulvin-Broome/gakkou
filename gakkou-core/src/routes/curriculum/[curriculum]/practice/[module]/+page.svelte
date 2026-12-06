<script lang="ts">
	import type { PageData } from './$types';
	import QuestionUI from '../../../../../components/QuestionUI.svelte';
	import { renderMarkdown } from '$lib/markdown/render';

	let { data }: { data: PageData } = $props();

	interface Feedback {
		correct: boolean;
		solution: string | null;
	}
	interface Summary {
		score: string;
		correctCount: number;
		total: number;
		results: Array<{ correct: boolean; solution: string | null }>;
	}

	const answers = $state<Array<unknown>>([]);
	$effect(() => {
		answers.length = data.questions.length;
		for (let i = 0; i < data.questions.length; i++) {
			if (answers[i] === undefined) answers[i] = null;
		}
	});

	let current = $state(0);
	let feedback = $state<Feedback | null>(null);
	let checking = $state(false);
	let finishing = $state(false);
	let error = $state<string | null>(null);
	let summary = $state<Summary | null>(null);

	const total = $derived(data.questions.length);
	const question = $derived(data.questions[current]);
	const checked = $derived(feedback !== null);
	const isLast = $derived(current === total - 1);

	function isAnswered(value: unknown): boolean {
		if (value === null || value === undefined) return false;
		if (typeof value === 'string') return value.trim() !== '';
		return true;
	}
	const canCheck = $derived(isAnswered(answers[current]));

	function onAnswer(value: unknown): void {
		answers[current] = value;
	}

	async function check(): Promise<void> {
		if (!canCheck || checking || checked || !question) return;
		checking = true;
		error = null;
		try {
			const res = await fetch(
				`/curriculum/${data.curriculumId}/practice/${data.module?.id}/check`,
				{
					method: 'POST',
					headers: { 'content-type': 'application/json' },
					body: JSON.stringify({
						typeId: question.typeId,
						seed: question.seed,
						answer: answers[current],
						ui: question.ui
					})
				}
			);
			const body = await res.json();
			if (!res.ok) throw new Error(body.error ?? 'Could not check answer.');
			feedback = { correct: body.correct, solution: body.solution ?? null };
		} catch (e) {
			error = e instanceof Error ? e.message : 'Could not check answer.';
		} finally {
			checking = false;
		}
	}

	function next(): void {
		if (!checked || isLast) return;
		current += 1;
		feedback = null;
		error = null;
	}

	async function finish(): Promise<void> {
		if (finishing) return;
		finishing = true;
		error = null;
		try {
			const res = await fetch(
				`/curriculum/${data.curriculumId}/practice/${data.module?.id}/finish`,
				{
					method: 'POST',
					headers: { 'content-type': 'application/json' },
					body: JSON.stringify({
						items: data.questions.map((q, i) => ({
							typeId: q.typeId,
							seed: q.seed,
							answer: answers[i],
							ui: q.ui
						}))
					})
				}
			);
			const body = await res.json();
			if (!res.ok) throw new Error(body.error ?? 'Could not finish the session.');
			summary = body as Summary;
		} catch (e) {
			error = e instanceof Error ? e.message : 'Could not finish the session.';
		} finally {
			finishing = false;
		}
	}
</script>

<div class="mx-auto max-w-2xl px-6 py-10">
	{#if data.error}
		<h1 class="mb-2 text-2xl font-bold text-slate-900 dark:text-slate-100">Not found</h1>
		<p class="mb-6 text-sm text-slate-500 dark:text-slate-400">{data.error}</p>
		<a href="/" class="text-blue-600 underline dark:text-blue-400">Back to home</a>
	{:else if summary}
		<h1 class="mb-1 text-2xl font-bold text-slate-900 dark:text-slate-100">{data.module?.title}</h1>
		<p class="mb-6 text-sm text-slate-500 dark:text-slate-400">Session complete</p>

		<div class="mb-6 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
			<h2 class="text-lg font-semibold text-slate-800 dark:text-slate-100">
				Score: {summary.score} ({summary.correctCount}/{summary.total})
			</h2>
			<div class="mt-4 flex flex-col gap-4">
				{#each data.questions as question, i (question.index)}
					{@const result = summary.results[i]}
					<div class="rounded-lg border border-slate-200 p-4 dark:border-slate-800">
						<div class="prose prose-slate max-w-none text-sm dark:prose-invert">
							<!-- eslint-disable-next-line svelte/no-at-html-tags -->
							{@html question.prompt}
						</div>
						<p
							class="mt-2 text-sm font-medium {result?.correct
								? 'text-emerald-600 dark:text-emerald-400'
								: 'text-rose-600 dark:text-rose-400'}"
						>
							{result?.correct ? 'Correct' : 'Incorrect'}
						</p>
						{#if !result?.correct && result?.solution}
							<div class="mt-2 rounded-lg bg-slate-50 p-3 text-sm dark:bg-slate-800">
								<span class="font-medium text-slate-700 dark:text-slate-200">Solution: </span>
								<!-- eslint-disable-next-line svelte/no-at-html-tags -->
								<span class="prose prose-slate max-w-none dark:prose-invert">{@html renderMarkdown(result.solution)}</span>
							</div>
						{/if}
					</div>
				{/each}
			</div>
			<a
				href={`/curriculum/${data.curriculumId}/practice/${data.module?.id}?run=${data.nextRunSeed}`}
				class="mt-4 inline-block rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
			>
				Try again
			</a>
		</div>
	{:else if question}
		<h1 class="mb-1 text-2xl font-bold text-slate-900 dark:text-slate-100">{data.module?.title}</h1>
		<p class="mb-6 text-sm text-slate-500 dark:text-slate-400">
			{total} question{total === 1 ? '' : 's'}
		</p>

		<div class="mb-4 flex items-center justify-between">
			<span class="text-sm font-medium text-slate-600 dark:text-slate-300">Question {current + 1} of {total}</span>
			<div class="h-2 w-40 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
				<div
					class="h-full rounded-full bg-indigo-600 transition-all"
					style={`width: ${((current + (checked ? 1 : 0)) / total) * 100}%`}
				></div>
			</div>
		</div>

		<QuestionUI
			kind={question.ui}
			prompt={question.prompt}
			options={question.options ?? []}
			answer={answers[current]}
			onAnswer={onAnswer}
			typeId={question.typeId}
			component={question.component}
			seed={question.seed}
			disabled={checked}
			revealed={checked}
			correct={feedback?.correct ?? false}
		/>

		{#if error}
			<p class="mt-4 text-sm text-rose-600 dark:text-rose-400">{error}</p>
		{/if}

		{#if checked && !feedback?.correct && feedback?.solution}
			<div class="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-4 dark:border-rose-900 dark:bg-rose-950">
				<div class="text-sm text-slate-700 dark:text-slate-200">
					<span class="font-medium">Solution: </span>
					<!-- eslint-disable-next-line svelte/no-at-html-tags -->
					<span class="prose prose-slate max-w-none dark:prose-invert">{@html renderMarkdown(feedback.solution)}</span>
				</div>
			</div>
		{/if}

		<div class="mt-5 flex gap-3">
			{#if !checked}
				<button
					type="button"
					onclick={check}
					disabled={!canCheck || checking}
					class="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
				>
					{checking ? 'Checking…' : 'Check answer'}
				</button>
			{:else if isLast}
				<button
					type="button"
					onclick={finish}
					disabled={finishing}
					class="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
				>
					{finishing ? 'Finishing…' : 'Finish'}
				</button>
			{:else}
				<button
					type="button"
					onclick={next}
					class="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-700"
				>
					Next
				</button>
			{/if}
		</div>
	{/if}
</div>
