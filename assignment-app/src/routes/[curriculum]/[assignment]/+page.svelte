<script lang="ts">
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import SplitEditor from '../../../components/SplitEditor.svelte';
	import { ui, toggleSidebar } from '../../../lib/ui.svelte';
	import type { ActionData, PageData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();

	const curriculumName = $derived(page.data.curriculum?.name ?? 'back');

	const onsave = async (text: string) => {
		const fd = new FormData();
		fd.set('answer', text);
		const res = await fetch(window.location.href, { method: 'POST', body: fd });
		if (!res.ok) throw new Error(String(res.status));
	};
</script>

<div class="flex h-full flex-col">
	<div
		data-testid="detail-header"
		class="shrink-0 border-b border-slate-200 bg-white px-6 py-3 flex items-center justify-between gap-4 dark:border-slate-800 dark:bg-slate-900"
	>
		<div class="flex flex-col">
			<a
				href="/{data.curriculumId}"
				class="text-xs text-slate-400 hover:text-slate-600 dark:text-slate-400 dark:hover:text-slate-200"
			>
				← {curriculumName}
			</a>
			<h1 class="text-lg font-bold text-slate-900 dark:text-slate-100">{data.assignment.title}</h1>
		</div>
		<div class="flex items-center gap-2">
			<button
				type="button"
				onclick={toggleSidebar}
				aria-pressed={ui.sidebarCollapsed}
				aria-label="Toggle sidebar"
				class="flex items-center gap-1.5 rounded-full border border-slate-200 px-3 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
			>
				<svg
					xmlns="http://www.w3.org/2000/svg"
					viewBox="0 0 20 20"
					fill="currentColor"
					class="h-3.5 w-3.5"
					aria-hidden="true"
				>
					<path
						fill-rule="evenodd"
						d="M2 4.75A.75.75 0 0 1 2.75 4h14.5a.75.75 0 0 1 0 1.5H2.75A.75.75 0 0 1 2 4.75Zm0 5.5A.75.75 0 0 1 2.75 9.5h14.5a.75.75 0 0 1 0 1.5H2.75A.75.75 0 0 1 2 10.25Zm.75 4.75a.75.75 0 0 0 0 1.5h14.5a.75.75 0 0 0 0-1.5H2.75Z"
						clip-rule="evenodd"
					/>
				</svg>
				{ui.sidebarCollapsed ? 'Show sidebar' : 'Hide sidebar'}
			</button>
			{#if data.assignment.status === 'locked'}
				<span class="bg-slate-100 text-slate-500 text-xs rounded-full px-3 py-1 dark:bg-slate-800 dark:text-slate-400">Locked</span>
			{:else if data.assignment.status === 'available'}
				<form method="POST" use:enhance class="flex items-center gap-2">
					<input type="hidden" name="_action" value="start" />
					<button
						type="submit"
						class="rounded-md bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700"
					>
						Start assignment
					</button>
				</form>
			{:else if data.assignment.status === 'in_progress'}
				<form method="POST" use:enhance class="flex items-center gap-2">
					<input type="hidden" name="_action" value="complete" />
					<input
						name="score"
						placeholder="score"
						class="w-24 rounded-md border border-slate-300 px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
					/>
					<button
						type="submit"
						class="rounded-md bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-700"
					>
						Mark done
					</button>
				</form>
			{:else if data.assignment.status === 'completed'}
				<div class="flex items-center gap-2">
					<span class="bg-emerald-100 text-emerald-700 text-xs rounded-full px-3 py-1 dark:bg-emerald-950 dark:text-emerald-300">Completed</span>
					{#if data.assignment.score}
						<span class="bg-emerald-50 text-emerald-600 text-xs rounded-full px-3 py-1 dark:bg-emerald-950 dark:text-emerald-300">
							Score {data.assignment.score}
						</span>
					{/if}
				</div>
			{/if}
		</div>
	</div>
	{#if form && 'message' in form}
		<p class="px-6 pt-2 text-xs text-red-500 shrink-0">{form.message}</p>
	{/if}
	<div class="flex-1 min-h-0">
		<SplitEditor
			promptBody={data.prompt.body}
			promptRaw={data.prompt.raw}
			answer={data.answer}
			files={data.files}
			status={data.assignment.status}
			{onsave}
		/>
	</div>
</div>
