<script lang="ts">
	import '../app.css';
	import type { Snippet } from 'svelte';
	import type { LayoutData } from './$types';
	import { page } from '$app/state';
	import { theme, cycleTheme, initThemeFromStorage } from '$lib/theme.svelte';

	let { children, data }: { children: Snippet; data: LayoutData } = $props();

	const activeApp = $derived(
		page.url.pathname.split('/')[2] ?? ''
	);

	const modeLabel = $derived(
		theme.mode === 'light' ? 'Light' : theme.mode === 'dark' ? 'Dark' : 'System'
	);

	$effect(() => {
		initThemeFromStorage();
	});
</script>

<div class="flex min-h-screen flex-col bg-slate-50 dark:bg-slate-950">
	<nav class="border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
		<div class="mx-auto flex max-w-5xl items-center gap-6 px-6 py-3">
			<a href="/" class="text-lg font-bold text-slate-900 dark:text-slate-100">gakkou</a>
			<div class="flex items-center gap-1">
				{#each data.apps as app (app.id)}
					<a
						href={`/app/${app.id}`}
						class="rounded-md px-3 py-1.5 text-sm transition-colors {activeApp === app.id
							? 'bg-indigo-50 font-semibold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300'
							: 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'}"
					>
						{#if app.icon}<span class="mr-1.5">{app.icon}</span>{/if}
						{app.name}
					</a>
				{/each}
			</div>
			<button
				type="button"
				onclick={cycleTheme}
				aria-label="Toggle theme"
				title={`Toggle theme (current: ${modeLabel})`}
				class="ml-auto flex items-center gap-1.5 rounded-full border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
			>
				{#if theme.mode === 'light'}
					<svg
						xmlns="http://www.w3.org/2000/svg"
						viewBox="0 0 20 20"
						fill="currentColor"
						class="h-3.5 w-3.5"
						aria-hidden="true"
					>
						<path
							d="M10 2a.75.75 0 0 1 .75.75v1.5a.75.75 0 0 1-1.5 0v-1.5A.75.75 0 0 1 10 2ZM10 15a.75.75 0 0 1 .75.75v1.5a.75.75 0 0 1-1.5 0v-1.5A.75.75 0 0 1 10 15ZM10 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM15.657 5.404a.75.75 0 1 0-1.06-1.06l-1.061 1.06a.75.75 0 0 0 1.06 1.06l1.06-1.06ZM6.464 14.596a.75.75 0 1 0-1.06-1.06l-1.06 1.06a.75.75 0 0 0 1.06 1.06l1.06-1.06ZM18 10a.75.75 0 0 1-.75.75h-1.5a.75.75 0 0 1 0-1.5h1.5A.75.75 0 0 1 18 10ZM5 10a.75.75 0 0 1-.75.75h-1.5a.75.75 0 0 1 0-1.5h1.5A.75.75 0 0 1 5 10ZM14.596 15.657a.75.75 0 0 0 1.06-1.06l-1.06-1.061a.75.75 0 1 0-1.06 1.06l1.06 1.06ZM5.404 6.464a.75.75 0 0 0 1.06-1.06l-1.06-1.06a.75.75 0 1 0-1.061 1.06l1.06 1.06Z"
						/>
					</svg>
				{:else if theme.mode === 'dark'}
					<svg
						xmlns="http://www.w3.org/2000/svg"
						viewBox="0 0 20 20"
						fill="currentColor"
						class="h-3.5 w-3.5"
						aria-hidden="true"
					>
						<path
							fill-rule="evenodd"
							d="M7.455 2.004a.75.75 0 0 1 .26.77 7 7 0 0 0 9.958 7.967.75.75 0 0 1 1.067.853A8.5 8.5 0 1 1 6.647 1.921a.75.75 0 0 1 .808.083Z"
							clip-rule="evenodd"
						/>
					</svg>
				{:else}
					<svg
						xmlns="http://www.w3.org/2000/svg"
						viewBox="0 0 20 20"
						fill="currentColor"
						class="h-3.5 w-3.5"
						aria-hidden="true"
					>
						<path
							fill-rule="evenodd"
							d="M2 4.25A2.25 2.25 0 0 1 4.25 2h11.5A2.25 2.25 0 0 1 18 4.25v8.5A2.25 2.25 0 0 1 15.75 15h-3.105a3.501 3.501 0 0 0 1.1 1.677A.75.75 0 0 1 13.26 18H6.74a.75.75 0 0 1-.484-1.323A3.501 3.501 0 0 0 7.355 15H4.25A2.25 2.25 0 0 1 2 12.75v-8.5Zm1.5 0a.75.75 0 0 1 .75-.75h11.5a.75.75 0 0 1 .75.75v7.5a.75.75 0 0 1-.75.75H4.25a.75.75 0 0 1-.75-.75v-7.5Z"
							clip-rule="evenodd"
						/>
					</svg>
				{/if}
				<span aria-hidden="true" class="hidden sm:inline">{modeLabel}</span>
			</button>
		</div>
	</nav>
	<main class="flex-1 min-h-0">
		{@render children()}
	</main>
</div>
