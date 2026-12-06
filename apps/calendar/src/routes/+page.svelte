<script lang="ts">
	import type { PageData } from './$types';
	import { page } from '$app/state';
	import { appBase } from '$lib/apps/base';
	import { buildAggregate } from '$lib/calendar/aggregate';
	import { addDays } from '$lib/calendar/schedule';
	import MonthGrid from './_components/MonthGrid.svelte';

	let { data }: { data: PageData } = $props();

	const base = $derived(appBase(page.url.pathname));

	const aggregate = $derived(buildAggregate(data.inputs, data.today));

	const hasScheduled = $derived(aggregate.scheduled.length > 0);

	// The grid needs a contiguous window; derive it from the earliest scheduled
	// date through the latest one present in the merged days.
	const windowStart = $derived(aggregate.days.length > 0 ? aggregate.days[0].date : data.today);
	const windowEnd = $derived(
		aggregate.days.length > 0
			? aggregate.days[aggregate.days.length - 1].date
			: addDays(data.today, 27)
	);

	const gridSchedule = $derived({
		days: aggregate.days,
		remaining: aggregate.totalRemaining,
		daysAvailable: aggregate.days.length,
		deadlinePassed: false,
		allComplete: aggregate.totalRemaining === 0
	});

	const activeCurricula = $derived(data.curricula.filter((c) => !c.archived));

	function plural(n: number, word: string): string {
		return `${n} ${word}${n === 1 ? '' : 's'}`;
	}
</script>

<div class="mx-auto max-w-5xl px-6 py-8">
	<div class="mb-6">
		<h1 class="text-2xl font-bold text-slate-900 dark:text-slate-100">Calendar</h1>
		<p class="text-sm text-slate-500 dark:text-slate-400" data-testid="aggregate-summary">
			{aggregate.totalRemaining} {plural(aggregate.totalRemaining, 'lesson')} remaining across
			{plural(aggregate.scheduled.length, 'curriculum')}
		</p>
	</div>

	<div class="mb-6 space-y-3">
		{#if aggregate.overdue.length > 0}
			<div
				class="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-300"
				data-testid="overdue-banner"
			>
				<p class="font-semibold">⚠ Overdue</p>
				<ul class="mt-1 space-y-0.5">
					{#each aggregate.overdue as c (c.id)}
						<li data-testid="overdue-item">
							{c.name} (deadline {c.deadline},
							{plural(c.remaining, 'lesson')} remaining)
						</li>
					{/each}
				</ul>
			</div>
		{/if}

		{#if aggregate.dueSoon.length > 0}
			<div
				class="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300"
				data-testid="due-soon-banner"
			>
				<p class="font-semibold">⏳ Due soon</p>
				<ul class="mt-1 space-y-0.5">
					{#each aggregate.dueSoon as c (c.id)}
						<li data-testid="due-soon-item">
							{c.name} (deadline {c.deadline},
							{plural(c.remaining, 'lesson')} remaining)
						</li>
					{/each}
				</ul>
			</div>
		{/if}

		{#if aggregate.noDeadline.length > 0}
			<div
				class="rounded-xl border border-slate-300 bg-slate-100 px-4 py-3 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
				data-testid="no-deadline-banner"
			>
				<p class="font-semibold">No deadline set</p>
				<p class="mt-1">
					{aggregate.noDeadline.map((c) => c.name).join(', ')}. Open a curriculum to set one.
				</p>
			</div>
		{/if}

		{#if aggregate.archivedCount > 0}
			<p class="text-xs text-slate-400 dark:text-slate-500" data-testid="archived-count">
				{aggregate.archivedCount} archived {aggregate.archivedCount === 1 ? 'curriculum' : 'curricula'}{' '}
				hidden.
			</p>
		{/if}
	</div>

	<div
		class="mb-8 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6 dark:border-slate-800 dark:bg-slate-900"
		data-window-start={windowStart}
		data-window-end={windowEnd}
		data-testid="aggregate-calendar"
	>
		{#if hasScheduled && aggregate.days.length > 0}
			<MonthGrid
				schedule={gridSchedule}
				today={data.today}
				{windowStart}
				{windowEnd}
				showCurriculum
			/>
		{:else if hasScheduled}
			<p class="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
				All scheduled lessons are complete — nothing left to show.
			</p>
		{:else}
			<p class="py-8 text-center text-sm text-slate-500 dark:text-slate-400" data-testid="aggregate-empty">
				No scheduled curricula yet. Set a deadline on a curriculum to see its lessons here.
			</p>
		{/if}
	</div>

	<div>
		<h2 class="mb-3 text-lg font-semibold text-slate-800 dark:text-slate-100">Curricula</h2>
		{#each activeCurricula as c (c.id)}
			<a
				href={`${base}/${c.id}`}
				class="block rounded-xl border border-slate-200 bg-white p-5 mb-4 transition-shadow hover:shadow-md dark:border-slate-800 dark:bg-slate-900"
			>
				<div class="flex items-baseline justify-between gap-4">
					<h3 class="text-lg font-semibold text-slate-800 dark:text-slate-100">{c.name}</h3>
					{#if c.deadline}
						<span class="shrink-0 text-xs font-medium text-slate-500 dark:text-slate-400">Deadline {c.deadline}</span>
					{:else}
						<span class="shrink-0 text-xs font-medium text-slate-400 dark:text-slate-500">No deadline</span>
					{/if}
				</div>
				<p class="mt-1 text-xs text-slate-400 dark:text-slate-500">
					{c.lessonsCompleted}/{c.lessonsTotal} lessons completed
				</p>
			</a>
		{/each}
	</div>
</div>
