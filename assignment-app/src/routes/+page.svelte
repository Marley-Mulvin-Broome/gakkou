<script lang="ts">
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
</script>

{#snippet progressRow(label: string, completed: number, total: number)}
	<div class="flex items-center gap-3">
		<span class="text-xs text-slate-500 w-20 shrink-0">{label}</span>
		<div class="h-1.5 flex-1 rounded-full bg-slate-100 overflow-hidden">
			<div
				class="h-full rounded-full bg-indigo-500"
				style={`width: ${total > 0 ? Math.round((completed / total) * 100) : 0}%`}
			></div>
		</div>
		<span class="text-xs text-slate-400 w-24 text-right">{completed}/{total}</span>
	</div>
{/snippet}

<div class="max-w-2xl mx-auto px-8 py-10">
	<h1 class="text-2xl font-bold text-slate-900 mb-1">Curricula</h1>
	<p class="text-sm text-slate-500 mb-6">Pick a curriculum to work through its assignments.</p>
	{#each data.curricula as c (c.id)}
		<a
			href={`/${c.id}`}
			class="block rounded-xl border border-slate-200 bg-white p-5 mb-4 transition-shadow hover:shadow-md"
		>
			<h2 class="text-lg font-semibold text-slate-800">{c.name}</h2>
			<div class="mt-4 space-y-2">
				{@render progressRow('Lessons', c.lessonsCompleted, c.lessonsTotal)}
				{@render progressRow('Assignments', c.assignmentsCompleted, c.assignmentsTotal)}
			</div>
		</a>
	{/each}
</div>
