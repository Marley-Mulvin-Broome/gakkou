<script lang="ts">
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
</script>

<div class="mx-auto max-w-2xl px-6 py-10">
	{#if data.app}
		<h1 class="mb-1 text-2xl font-bold text-slate-900 dark:text-slate-100">
			{#if data.app.icon}<span class="mr-2">{data.app.icon}</span>{/if}
			{data.app.name}
		</h1>
		{#if data.app.description}<p class="mb-6 text-sm text-slate-500 dark:text-slate-400">{data.app.description}</p>{/if}
		<div class="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-500">
			This app is registered but has no routes mounted yet.
		</div>
	{:else}
		<h1 class="mb-1 text-2xl font-bold text-slate-900 dark:text-slate-100">Unknown app</h1>
		<p class="mb-6 text-sm text-slate-500 dark:text-slate-400">No registered app matches this id.</p>
		<a href="/" class="text-blue-600 underline dark:text-blue-400">Back to home</a>
	{/if}
</div>
