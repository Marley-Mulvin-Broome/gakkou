<script lang="ts">
	import type { PageData } from './$types';
	import { page } from '$app/state';
	import { appBase } from '$lib/apps/base';
	import Graph from '../_components/Graph.svelte';

	let { data }: { data: PageData } = $props();

	const base = $derived(appBase(page.url.pathname));
</script>

<div class="max-w-6xl mx-auto px-8 py-10">
	<div class="mb-6">
		<a href={`${base}`} class="text-sm text-indigo-600 hover:text-indigo-800 dark:text-indigo-400 dark:hover:text-indigo-300">&larr; All curricula</a>
		<h1 class="text-2xl font-bold text-slate-900 mt-2 dark:text-slate-100">{data.curriculumName}</h1>
		<p class="text-sm text-slate-500 dark:text-slate-400">
			{data.lessons.length} {data.lessons.length === 1 ? 'lesson' : 'lessons'} · modules
			grouped by milestone
		</p>
	</div>

	<div class="flex flex-wrap gap-4 mb-6 text-xs">
		<div class="flex items-center gap-1.5">
			<span class="h-3 w-3 rounded-sm bg-emerald-500"></span>
			<span class="text-slate-600 dark:text-slate-300">completed</span>
		</div>
		<div class="flex items-center gap-1.5">
			<span class="h-3 w-3 rounded-sm bg-amber-500"></span>
			<span class="text-slate-600 dark:text-slate-300">in progress</span>
		</div>
		<div class="flex items-center gap-1.5">
			<span class="h-3 w-3 rounded-sm bg-blue-500"></span>
			<span class="text-slate-600 dark:text-slate-300">pending</span>
		</div>
		<div class="flex items-center gap-1.5">
			<span class="h-3 w-3 rounded-sm border-2 border-dashed border-slate-400 bg-transparent"></span>
			<span class="text-slate-600 dark:text-slate-300">milestone (reviews its module)</span>
		</div>
		<div class="flex items-center gap-1.5">
			<svg width="28" height="10" aria-hidden="true">
				<line x1="1" y1="5" x2="24" y2="5" stroke="#94a3b8" stroke-width="1.5" stroke-dasharray="5 4" />
				<path d="M 22 2 L 27 5 L 22 8 z" fill="#94a3b8" />
			</svg>
			<span class="text-slate-600 dark:text-slate-300">reviews</span>
		</div>
	</div>

	<div class="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
		<Graph lessons={data.lessons} />
	</div>
</div>
