<script lang="ts">
	import '../app.css';
	import type { Snippet } from 'svelte';
	import Sidebar from '../components/Sidebar.svelte';

	let { children }: { children: Snippet } = $props();
</script>

<div class="flex min-h-screen bg-slate-50">
	<Sidebar />
	<main class="flex-1 min-w-0 h-screen overflow-y-auto">
		{@render children()}
	</main>
</div>
