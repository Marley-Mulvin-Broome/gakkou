<script lang="ts">
	import type { ActionData, PageData } from './$types';
	import { page } from '$app/state';
	import { appBase } from '$lib/apps/base';
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { buildSchedule, isIsoDate } from '$lib/calendar/schedule';
	import { untrack } from 'svelte';
	import MonthGrid from '../_components/MonthGrid.svelte';

	let { data, form }: { data: PageData; form: ActionData } = $props();

	const base = $derived(appBase(page.url.pathname));

	let saved = $state<string | null>(untrack(() => data.deadline));
	let draft = $state<string>(untrack(() => data.deadline ?? data.previewDeadline));
	let confirming = $state(false);

	$effect(() => {
		saved = data.deadline;
	});

	$effect(() => {
		if (form && 'success' in form && form.success) {
			saved = form.deadline;
			draft = form.deadline;
			confirming = false;
		}
	});

	const draftValid = $derived(isIsoDate(draft) && draft > data.today);
	const effectiveDeadline = $derived(draftValid ? draft : (saved ?? data.previewDeadline));
	const isPreview = $derived(draft !== saved);
	const canApply = $derived(draftValid && isPreview);

	const schedule = $derived(buildSchedule(data.lessons, data.today, effectiveDeadline));
	const lessonsPerDay = $derived(
		schedule.daysAvailable > 0 ? schedule.remaining / schedule.daysAvailable : schedule.remaining
	);

	const validationMessage = $derived(
		!isIsoDate(draft)
			? 'Enter a valid date (YYYY-MM-DD).'
			: draft <= data.today
				? 'The deadline must be in the future.'
				: null
	);

	const submitEnhance = () => async ({ result, update }: any) => {
		if (result.type === 'success') {
			await invalidateAll();
		}
		await update({ reset: false });
	};
</script>

<div class="mx-auto max-w-5xl px-6 py-8">
	<div class="mb-6">
		<a href={`${base}`} class="text-sm text-indigo-600 hover:text-indigo-800 dark:text-indigo-400 dark:hover:text-indigo-300">&larr; All curricula</a>
		<h1 class="mt-2 text-2xl font-bold text-slate-900 dark:text-slate-100">{data.curriculumName}</h1>
		<p class="text-sm text-slate-500 dark:text-slate-400">
			Deadline schedule for {data.lessons.length} lessons
		</p>
	</div>

	{#if !data.hasDeadline}
		<div
			class="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300"
			data-testid="no-deadline-banner"
		>
			No deadline is set for this curriculum. A 28-day horizon is shown as a preview — apply a
			deadline to commit it.
		</div>
	{/if}

	<div class="mb-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
		<div class="flex flex-wrap items-end gap-4">
			<label class="flex flex-col text-xs font-medium text-slate-500 dark:text-slate-400">
				Deadline
				<input
					type="date"
					bind:value={draft}
					data-testid="deadline-input"
					class="mt-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 shadow-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
				/>
			</label>

			<div class="flex items-center gap-2">
				<button
					type="button"
					disabled={!canApply}
					onclick={() => (confirming = true)}
					data-testid="apply-button"
					class="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300"
				>
					Apply deadline
				</button>
				<button
					type="button"
					disabled={!isPreview}
					onclick={() => (draft = saved ?? data.previewDeadline)}
					data-testid="reset-button"
					class="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
				>
					Reset
				</button>
			</div>

			{#if isPreview}
				<span
					class="rounded-full bg-indigo-100 px-3 py-1 text-xs font-semibold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300"
					data-testid="preview-indicator"
				>
					Preview — not saved
				</span>
			{:else}
				<span
					class="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
					data-testid="saved-indicator"
				>
					Saved deadline: {saved}
				</span>
			{/if}
		</div>

		{#if validationMessage}
			<p class="mt-2 text-xs text-red-500 dark:text-red-400">{validationMessage}</p>
		{/if}

		<div class="mt-4 flex flex-wrap gap-x-6 gap-y-1 border-t border-slate-100 pt-3 text-sm text-slate-600 dark:border-slate-800 dark:text-slate-300">
			<span><strong class="text-slate-800 dark:text-slate-100">{schedule.remaining}</strong> lessons remaining</span>
			<span><strong class="text-slate-800 dark:text-slate-100">{schedule.daysAvailable}</strong> days</span>
			<span>~<strong class="text-slate-800 dark:text-slate-100">{lessonsPerDay.toFixed(1)}</strong> lessons/day</span>
			{#if schedule.allComplete}
				<span class="font-medium text-emerald-600 dark:text-emerald-400">All lessons complete 🎉</span>
			{/if}
		</div>
	</div>

	<div
		class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6 dark:border-slate-800 dark:bg-slate-900"
		data-window-start={data.today}
		data-window-end={effectiveDeadline}
		data-testid="calendar-window"
	>
		{#if schedule.deadlinePassed}
			<p class="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
				The selected deadline is in the past — no schedule can be shown.
			</p>
		{:else}
			<MonthGrid
				{schedule}
				today={data.today}
				windowStart={data.today}
				windowEnd={effectiveDeadline}
			/>
		{/if}
	</div>
</div>

<form
	id="deadline-form"
	method="POST"
	action="?/setDeadline"
	use:enhance={submitEnhance}
	class="hidden"
>
	<input type="hidden" name="deadline" value={draft} />
</form>

{#if confirming}
	<div
		class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
		data-testid="confirm-dialog"
	>
		<div class="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
			<h2 class="text-lg font-bold text-slate-900 dark:text-slate-100">Change deadline?</h2>
			<p class="mt-2 text-sm text-slate-600 dark:text-slate-300">
				Are you sure? This changes the deadline for <strong>{data.curriculumName}</strong> to
				<strong>{draft}</strong>.
			</p>
			{#if form && 'message' in form}
				<p class="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-600 dark:bg-red-950 dark:text-red-300">{form.message}</p>
			{/if}
			<div class="mt-5 flex justify-end gap-2">
				<button
					type="button"
					onclick={() => (confirming = false)}
					data-testid="confirm-cancel"
					class="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
				>
					Cancel
				</button>
				<button
					type="submit"
					form="deadline-form"
					data-testid="confirm-apply"
					class="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"
				>
					Confirm
				</button>
			</div>
		</div>
	</div>
{/if}
