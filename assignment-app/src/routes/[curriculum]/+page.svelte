<script lang="ts">
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	const active = $derived(
		data.assignments.filter((a) => a.status === 'available' || a.status === 'in_progress')
	);
	const completed = $derived(data.assignments.filter((a) => a.status === 'completed'));
	const locked = $derived(data.assignments.filter((a) => a.status === 'locked'));
</script>

<div class="max-w-2xl mx-auto px-8 py-10">
	<h1 class="text-2xl font-bold text-slate-900">{data.curriculum.name}</h1>
	<p class="text-sm text-slate-500 mb-4">
		{data.assignments.length} {data.assignments.length === 1 ? 'assignment' : 'assignments'}
	</p>

	{#if data.paceSummary}
		<div class="flex flex-wrap gap-2 mb-6">
			<span class="text-xs font-medium rounded-full px-3 py-1 bg-slate-100 text-slate-600">
				Due {data.paceSummary.deadline}
			</span>
			<span class="text-xs font-medium rounded-full px-3 py-1 bg-slate-100 text-slate-600">
				{data.paceSummary.lessonsPerDayNeeded} lessons/day needed
			</span>
			{#if data.paceSummary.onTrack}
				<span class="text-xs font-medium rounded-full px-3 py-1 bg-emerald-100 text-emerald-700">
					On track
				</span>
			{:else}
				<span class="text-xs font-medium rounded-full px-3 py-1 bg-amber-100 text-amber-700">
					Behind schedule
				</span>
			{/if}
			<span class="text-xs font-medium rounded-full px-3 py-1 bg-indigo-100 text-indigo-700">
				{data.paceSummary.lessonsCompleted}/{data.paceSummary.lessonsTotal} lessons
			</span>
		</div>
	{/if}

	{#each active as a (a.id)}
		<a
			href={`/${data.curriculum.id}/${a.id}`}
			class="block rounded-lg border border-slate-200 bg-white px-4 py-3 mb-2 hover:border-indigo-300 transition-colors"
		>
			<div class="flex items-center justify-between gap-3">
				<span class="text-sm font-medium text-slate-800">{a.title}</span>
				{#if a.status === 'in_progress'}
					<span
						class="text-[11px] font-medium rounded-full px-2.5 py-0.5 bg-amber-100 text-amber-700"
					>
						In progress
					</span>
				{:else}
					<span class="text-[11px] font-medium rounded-full px-2.5 py-0.5 bg-blue-100 text-blue-700">
						Available
					</span>
				{/if}
			</div>
			{#if a.status === 'in_progress'}
				<p class="text-[11px] text-slate-400 mt-1">Continue working</p>
			{:else if a.trigger_lessons.length > 0}
				<p class="text-[11px] text-slate-400 mt-1">
					Unlocks after lesson {a.trigger_lessons.join(', ')}
				</p>
			{/if}
		</a>
	{/each}

	{#if completed.length > 0}
		<h2 class="text-xs font-semibold uppercase tracking-widest text-slate-400 mt-8 mb-3">
			Completed
		</h2>
		{#each completed as a (a.id)}
			<a
				href={`/${data.curriculum.id}/${a.id}`}
				class="block rounded-lg border border-slate-100 bg-white/50 px-4 py-3 mb-2"
			>
				<div class="flex items-center justify-between gap-3">
					<span class="text-sm font-medium text-slate-500 line-through">{a.title}</span>
					<span class="flex items-center gap-2">
						<span
							class="text-[11px] font-medium rounded-full px-2.5 py-0.5 bg-emerald-100 text-emerald-700"
						>
							Done
						</span>
						{#if a.score}
							<span
								class="text-[11px] font-medium rounded-full px-2.5 py-0.5 bg-emerald-50 text-emerald-600"
							>
								Score {a.score}
							</span>
						{/if}
					</span>
				</div>
			</a>
		{/each}
	{/if}

	{#if locked.length > 0}
		<h2 class="text-xs font-semibold uppercase tracking-widest text-slate-400 mt-8 mb-3">
			Locked
		</h2>
		{#each locked as a (a.id)}
			<div class="rounded-lg border border-dashed border-slate-200 px-4 py-3 mb-2">
				<div class="flex items-center justify-between gap-3">
					<span class="text-sm text-slate-400">{a.title}</span>
					<span class="text-[11px] font-medium rounded-full px-2.5 py-0.5 bg-slate-100 text-slate-500">
						Locked
					</span>
				</div>
				{#if a.trigger_lessons.length > 0}
					<p class="text-[11px] text-slate-400 mt-1">
						Unlocks after lesson {a.trigger_lessons.join(', ')}
					</p>
				{/if}
			</div>
		{/each}
	{/if}
</div>
