<script lang="ts">
	import type { PageData } from './$types';
	import type { MasteryStatus } from '$lib/practice/questionTypes';

	let { data }: { data: PageData } = $props();

	function statusOf(moduleId: string): MasteryStatus {
		return data.mastery[moduleId]?.status ?? 'not_started';
	}

	function statusLabel(status: MasteryStatus): string {
		if (status === 'mastered') return 'Mastered';
		if (status === 'practicing') return 'Practicing';
		return 'Not started';
	}

	function statusClass(status: MasteryStatus): string {
		if (status === 'mastered')
			return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-800';
		if (status === 'practicing')
			return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800';
		return 'bg-slate-50 text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700';
	}
</script>

<div class="mx-auto max-w-2xl px-6 py-10">
	<div class="mb-6 flex items-center justify-between">
		<div>
			<h1 class="text-2xl font-bold text-slate-900 dark:text-slate-100">Practice</h1>
			<p class="text-sm text-slate-500 dark:text-slate-400">{data.curriculumId}</p>
		</div>
	</div>

	{#if data.modules.length === 0}
		<p class="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-500">
			No practice modules configured for this curriculum.
		</p>
	{:else}
		<div class="flex flex-col gap-4">
			{#each data.modules as module (module.id)}
				{@const status = statusOf(module.id)}
				{@const entry = data.mastery[module.id]}
				<a
					href={`/curriculum/${data.curriculumId}/practice/${module.id}`}
					class="block rounded-xl border border-slate-200 bg-white p-5 transition-shadow hover:shadow-md dark:border-slate-800 dark:bg-slate-900"
				>
					<div class="flex items-center justify-between">
						<h2 class="text-lg font-semibold text-slate-800 dark:text-slate-100">{module.title}</h2>
						<span
							class="rounded-full border px-2.5 py-0.5 text-xs font-medium {statusClass(status)}"
						>
							{statusLabel(status)}
						</span>
					</div>
					<div class="mt-2 flex items-center gap-4 text-sm text-slate-500 dark:text-slate-400">
						{#if entry}
							<span>
								Streak {entry.streak}/{module.masteryThreshold}
							</span>
							<span>Best {entry.bestStreak}</span>
							<span>{entry.attempts} attempt{entry.attempts === 1 ? '' : 's'}</span>
						{:else}
							<span>{module.questionsPerRun} questions per run</span>
						{/if}
					</div>
				</a>
			{/each}
		</div>
	{/if}
</div>
