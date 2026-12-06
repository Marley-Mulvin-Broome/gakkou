<script lang="ts">
	import type { WidgetProps } from '$lib/widgets/manifest';
	import type { MasteryStatus } from '$lib/practice/questionTypes';

	let { context }: WidgetProps = $props();

	const curriculaWithPractice = $derived(
		context.curricula.filter((curriculum) => (curriculum.practice?.length ?? 0) > 0)
	);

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

<div data-testid="practice-widget" class="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
	<h1 class="mb-1 text-2xl font-bold text-slate-900 dark:text-slate-100">Practice</h1>
	<p class="mb-6 text-sm text-slate-500 dark:text-slate-400">Drill questions and track mastery.</p>

	{#if curriculaWithPractice.length === 0}
		<p
			class="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-500"
		>
			No practice modules configured yet.
		</p>
	{:else}
		<div class="flex flex-col gap-4">
			{#each curriculaWithPractice as curriculum (curriculum.id)}
				<div
					data-testid="practice-curriculum"
					class="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
				>
					<a
						href={`/curriculum/${curriculum.id}/practice`}
						class="mb-4 block text-lg font-semibold text-slate-800 hover:underline dark:text-slate-100"
					>
						{curriculum.name}
					</a>
					<div class="flex flex-col gap-3">
						{#each curriculum.practice ?? [] as module (module.id)}
							<div data-testid="practice-module" class="flex items-center justify-between gap-4">
								<div class="min-w-0">
									<a
										data-testid="practice-link"
										href={`/curriculum/${curriculum.id}/practice/${module.id}`}
										class="block truncate text-sm font-medium text-slate-800 hover:underline dark:text-slate-100"
									>
										{module.title}
									</a>
									<div class="mt-1 flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
										<span>Streak {module.streak}/{module.masteryThreshold}</span>
										<span>·</span>
										<span>Best {module.bestStreak}</span>
										<span>·</span>
										<span>{module.attempts} attempt{module.attempts === 1 ? '' : 's'}</span>
									</div>
								</div>
								<span
									data-testid="practice-badge"
									class="shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-medium {statusClass(
										module.status
									)}"
								>
									{statusLabel(module.status)}
								</span>
							</div>
						{/each}
					</div>
				</div>
			{/each}
		</div>
	{/if}
</div>
