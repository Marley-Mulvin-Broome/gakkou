<script lang="ts">
	import '../app.css';
	import type { Snippet } from 'svelte';
	import { page } from '$app/state';
	import Sidebar from '../components/Sidebar.svelte';
	import { ui, initSidebarFromStorage } from '../lib/ui.svelte';
	import { initThemeFromStorage } from '../lib/theme.svelte';

	let { children }: { children: Snippet } = $props();

	const isAssignmentPage = $derived(Boolean(page.params.assignment));
	const hideSidebar = $derived(isAssignmentPage && ui.sidebarCollapsed);

	$effect(() => {
		initSidebarFromStorage();
		initThemeFromStorage();
	});
</script>

<div class="flex min-h-screen bg-slate-50 dark:bg-slate-950">
	{#if !hideSidebar}
		<Sidebar />
	{/if}
	<main class="flex-1 min-w-0 h-screen overflow-y-auto">
		{@render children()}
	</main>
</div>
