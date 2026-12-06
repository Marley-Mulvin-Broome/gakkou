<script lang="ts">
	import type { PageData } from './$types';
	import { page } from '$app/state';
	import { appBase } from '$lib/apps/base';

	let { data }: { data: PageData } = $props();

	const base = $derived(appBase(page.url.pathname));
</script>

<div class="max-w-2xl mx-auto px-8 py-10">
	<h1 class="text-2xl font-bold text-slate-900 mb-1 dark:text-slate-100">Lesson Graph</h1>
	<p class="text-sm text-slate-500 mb-6 dark:text-slate-400">
		Pick a curriculum to view its lessons as a visual graph.
	</p>
	{#each data.curricula as c (c.id)}
		<a
			href={`${base}/${c.id}`}
			class="block rounded-xl border border-slate-200 bg-white p-5 mb-4 transition-shadow hover:shadow-md dark:border-slate-800 dark:bg-slate-900"
		>
			<h2 class="text-lg font-semibold text-slate-800 dark:text-slate-100">{c.name}</h2>
		</a>
	{/each}
</div>
