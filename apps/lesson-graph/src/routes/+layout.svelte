<script lang="ts">
	import type { Snippet } from 'svelte';

	let { children }: { children: Snippet } = $props();
</script>

<div class="min-h-screen bg-slate-50 dark:bg-slate-950">
	<main class="min-w-0">{@render children()}</main>
</div>
