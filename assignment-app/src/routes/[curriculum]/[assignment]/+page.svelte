<script lang="ts">
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import SplitEditor from '../../../components/SplitEditor.svelte';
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
		class="shrink-0 border-b border-slate-200 bg-white px-6 py-3 flex items-center justify-between gap-4"
	>
		<div class="flex flex-col">
			<a href="/{data.curriculumId}" class="text-xs text-slate-400 hover:text-slate-600">
				← {curriculumName}
			</a>
			<h1 class="text-lg font-bold text-slate-900">{data.assignment.title}</h1>
		</div>
		{#if data.assignment.status === 'locked'}
			<span class="bg-slate-100 text-slate-500 text-xs rounded-full px-3 py-1">Locked</span>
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
					class="w-24 rounded-md border border-slate-300 px-2 py-1 text-sm"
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
				<span class="bg-emerald-100 text-emerald-700 text-xs rounded-full px-3 py-1">Completed</span>
				{#if data.assignment.score}
					<span class="bg-emerald-50 text-emerald-600 text-xs rounded-full px-3 py-1">
						Score {data.assignment.score}
					</span>
				{/if}
			</div>
		{/if}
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
