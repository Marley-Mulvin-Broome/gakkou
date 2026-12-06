<script lang="ts">
	import type { WidgetProps } from '$lib/widgets/manifest';

	let { context }: WidgetProps = $props();
</script>

<div class="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
	<h1 class="mb-1 text-2xl font-bold text-slate-900 dark:text-slate-100">Apps</h1>
	<p class="mb-6 text-sm text-slate-500 dark:text-slate-400">Pick an app to get started.</p>
	{#each context.apps as app (app.id)}
		<a
			href={`/app/${app.id}`}
			class="mb-4 block rounded-xl border border-slate-200 bg-white p-5 transition-shadow hover:shadow-md dark:border-slate-800 dark:bg-slate-900"
		>
			<h2 class="text-lg font-semibold text-slate-800 dark:text-slate-100">
				{#if app.icon}<span class="mr-2">{app.icon}</span>{/if}
				{app.name}
				{#if app.default}<span class="ml-2 rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-600 dark:bg-indigo-950 dark:text-indigo-300">default</span>{/if}
			</h2>
			{#if app.description}<p class="mt-1 text-sm text-slate-500 dark:text-slate-400">{app.description}</p>{/if}
		</a>
	{/each}
</div>
