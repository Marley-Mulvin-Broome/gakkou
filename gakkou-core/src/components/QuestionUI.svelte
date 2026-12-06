<script lang="ts">
	import { renderMarkdown } from '$lib/markdown/render';
	import type { QuestionComponent, QuestionUiKind } from '$lib/practice/questionTypes';
	import { resolveCustomComponent } from '$lib/practice/components';

	interface Props {
		kind: QuestionUiKind;
		prompt: string;
		options?: Array<{ text: string }>;
		answer: unknown;
		onAnswer: (value: unknown) => void;
		typeId?: string;
		component?: QuestionComponent;
		seed?: string;
		revealed?: boolean;
		correct?: boolean;
		disabled?: boolean;
	}

	let {
		kind,
		prompt,
		options = [],
		answer,
		onAnswer,
		typeId,
		component,
		seed = '',
		revealed = false,
		correct = false,
		disabled = false
	}: Props = $props();

	const promptHtml = $derived(renderMarkdown(prompt));

	// Resolve the custom component (if any). When present, it replaces either the
	// answer-input area (`input` scope) or the whole card (`full` scope). When
	// absent, the template `kind` widget below is used as the fallback (§5.5).
	const custom = $derived.by(() =>
		typeId ? resolveCustomComponent(typeId, component) : undefined
	);

	function setAnswer(value: unknown): void {
		if (disabled) return;
		onAnswer(value);
	}

	function onNumericInput(e: Event): void {
		const target = e.currentTarget as HTMLInputElement;
		const value = target.value.trim();
		setAnswer(value === '' ? null : Number(value));
	}
</script>

{#if custom?.scope === 'full'}
	{@const Full = custom.component}
	<Full question={{ prompt, seed }} onAnswer={setAnswer} />
{:else}
	<div class="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
		<div class="prose prose-slate max-w-none dark:prose-invert">
			<!-- eslint-disable-next-line svelte/no-at-html-tags -->
			{@html promptHtml}
		</div>

		<div class="mt-4">
			{#if custom?.scope === 'input'}
				{@const Input = custom.component}
				<fieldset class="contents" disabled={disabled}>
					<Input answer={answer} onAnswer={setAnswer} prompt={prompt} />
				</fieldset>
			{:else if kind === 'expression'}
				<input
					type="text"
					class="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-100 dark:placeholder:text-slate-500"
					placeholder={'Enter your answer (e.g. 24x^3 or \\frac{24x^3}{1})'}
					value={typeof answer === 'string' ? answer : ''}
					oninput={(e) => setAnswer((e.currentTarget as HTMLInputElement).value)}
					disabled={disabled}
				/>
			{:else if kind === 'multiple-choice'}
				<div class="flex flex-col gap-2">
					{#each options as option, i (i)}
						<label
							class="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 px-3 py-2 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
							class:border-indigo-500={!disabled && answer === i}
						>
							<input
								type="radio"
								name="choice"
								class="mt-1"
								checked={answer === i}
								onchange={() => setAnswer(i)}
								disabled={disabled}
							/>
							<span class="prose prose-slate max-w-none text-sm dark:prose-invert">
								<!-- eslint-disable-next-line svelte/no-at-html-tags -->
								{@html renderMarkdown(option.text)}
							</span>
						</label>
					{/each}
				</div>
			{:else if kind === 'numeric'}
				<input
					type="number"
					class="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-100 dark:placeholder:text-slate-500"
					placeholder="Enter a number"
					value={typeof answer === 'number' ? String(answer) : ''}
					oninput={onNumericInput}
					disabled={disabled}
				/>
			{:else if kind === 'boolean'}
				<div class="flex gap-2">
					<button
						type="button"
						class="rounded-lg border px-4 py-2 text-sm font-medium transition-colors"
						class:border-indigo-500={answer === true}
						class:bg-indigo-50={answer === true}
						class:text-indigo-700={answer === true}
						class:border-slate-300={answer !== true}
						class:text-slate-600={answer !== true}
						onclick={() => setAnswer(true)}
						disabled={disabled}
					>
						True
					</button>
					<button
						type="button"
						class="rounded-lg border px-4 py-2 text-sm font-medium transition-colors"
						class:border-indigo-500={answer === false}
						class:bg-indigo-50={answer === false}
						class:text-indigo-700={answer === false}
						class:border-slate-300={answer !== false}
						class:text-slate-600={answer !== false}
						onclick={() => setAnswer(false)}
						disabled={disabled}
					>
						False
					</button>
				</div>
			{:else if kind === 'markdown-answer'}
				<textarea
					rows="4"
					class="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-100 dark:placeholder:text-slate-500"
					placeholder="Write your answer in markdown..."
					value={typeof answer === 'string' ? answer : ''}
					oninput={(e) => setAnswer((e.currentTarget as HTMLTextAreaElement).value)}
					disabled={disabled}
				></textarea>
			{/if}
		</div>

		{#if revealed}
			<p class="mt-3 text-sm font-medium {correct ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}">
				{correct ? 'Correct' : 'Incorrect'}
			</p>
		{/if}
	</div>
{/if}
