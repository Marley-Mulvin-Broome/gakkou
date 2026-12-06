<script lang="ts">
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	const nonEmpty = $derived(data.curricula.filter((c) => c.assignmentsTotal > 0));
	const empty = $derived(data.curricula.filter((c) => c.assignmentsTotal === 0));
</script>

{#snippet progressRow(label: string, completed: number, total: number)}
	<div class="flex items-center gap-3">
		<span class="text-xs text-slate-500 w-20 shrink-0 dark:text-slate-400">{label}</span>
		<div class="h-1.5 flex-1 rounded-full bg-slate-100 overflow-hidden dark:bg-slate-800">
			<div
				class="h-full rounded-full bg-indigo-500"
				style={`width: ${total > 0 ? Math.round((completed / total) * 100) : 0}%`}
			></div>
		</div>
		<span class="text-xs text-slate-400 w-24 text-right dark:text-slate-500">{completed}/{total}</span>
	</div>
{/snippet}

{#snippet progressRowMuted(label: string, completed: number, total: number)}
	<div class="flex items-center gap-3">
		<span class="text-xs text-slate-400 w-20 shrink-0 dark:text-slate-500">{label}</span>
		<div class="h-1.5 flex-1 rounded-full bg-slate-100 overflow-hidden dark:bg-slate-800">
			<div
				class="h-full rounded-full bg-slate-300 dark:bg-slate-700"
				style={`width: ${total > 0 ? Math.round((completed / total) * 100) : 0}%`}
			></div>
		</div>
		<span class="text-xs text-slate-400 w-24 text-right dark:text-slate-500">{completed}/{total}</span>
	</div>
{/snippet}

<div class="max-w-2xl mx-auto px-8 py-10">
	<h1 class="text-2xl font-bold text-slate-900 mb-1 dark:text-slate-100">Curricula</h1>
	<p class="text-sm text-slate-500 mb-6 dark:text-slate-400">
		Pick a curriculum to work through its assignments.
	</p>
	{#each nonEmpty as c (c.id)}
		<a
			href={`/${c.id}`}
			class="block rounded-xl border border-slate-200 bg-white p-5 mb-4 transition-shadow hover:shadow-md dark:border-slate-800 dark:bg-slate-900"
		>
			<h2 class="text-lg font-semibold text-slate-800 dark:text-slate-100">{c.name}</h2>
			<div class="mt-4 space-y-2">
				{@render progressRow('Lessons', c.lessonsCompleted, c.lessonsTotal)}
				{@render progressRow('Assignments', c.assignmentsCompleted, c.assignmentsTotal)}
			</div>
		</a>
	{/each}
	{#if empty.length > 0}
		<details class="mt-2">
			<summary
				class="text-xs uppercase tracking-widest text-slate-400 cursor-pointer select-none dark:text-slate-500"
			>
				No assignments ({empty.length})
			</summary>
			<div class="mt-3">
				{#each empty as c (c.id)}
					<a
						href={`/${c.id}`}
						class="block px-1 py-2 text-slate-400 hover:text-slate-500 dark:text-slate-500 dark:hover:text-slate-400"
					>
						<span class="text-sm">{c.name}</span>
						<div class="mt-1 space-y-1">
							{@render progressRowMuted('Lessons', c.lessonsCompleted, c.lessonsTotal)}
							{@render progressRowMuted('Assignments', c.assignmentsCompleted, c.assignmentsTotal)}
						</div>
					</a>
				{/each}
			</div>
		</details>
	{/if}
</div>
