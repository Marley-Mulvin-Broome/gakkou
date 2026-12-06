<script lang="ts">
	import { renderMarkdown } from '$lib/markdown/render';

	interface Props {
		answer: unknown;
		onAnswer: (value: unknown) => void;
		prompt?: string;
	}

	let { answer, onAnswer }: Props = $props();

	const value = $derived(typeof answer === 'string' ? answer : '');
	const previewHtml = $derived(value.trim() === '' ? '' : renderMarkdown(`$${value}$`));
</script>

<div class="flex flex-col gap-2">
	<input
		type="text"
		class="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-100 dark:placeholder:text-slate-500"
		placeholder="Enter your answer (e.g. 24x^3)"
		value={value}
		oninput={(e) => onAnswer((e.currentTarget as HTMLInputElement).value)}
	/>

	<div class="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800">
		<span class="mb-1 block text-xs font-medium uppercase tracking-wide text-slate-400 dark:text-slate-500">
			Preview
		</span>
		{#if previewHtml === ''}
			<span class="text-sm text-slate-400 dark:text-slate-500">Type an expression to preview it…</span>
		{:else}
			<span class="prose prose-slate max-w-none text-sm">
				<!-- eslint-disable-next-line svelte/no-at-html-tags -->
				{@html previewHtml}
			</span>
		{/if}
	</div>
</div>
