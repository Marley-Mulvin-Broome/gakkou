<script lang="ts">
	import { page } from '$app/state';
	import { appBase } from '$lib/apps/base';

	const base = $derived(appBase(page.url.pathname));
	const message = $derived(page.error?.message ?? 'Something went wrong');
</script>

<div class="flex min-h-screen flex-col items-center justify-center gap-4 px-4 text-center">
	<p class="text-8xl font-bold text-slate-800 dark:text-slate-200">{page.status}</p>
	<p class="text-xl text-slate-600 dark:text-slate-300">{message}</p>
	<a href={base || '/'} class="text-blue-600 underline dark:text-blue-400">Back to home</a>
</div>