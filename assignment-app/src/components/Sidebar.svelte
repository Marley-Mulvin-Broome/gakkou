<script lang="ts">
	import { page } from '$app/state';
	import { theme, cycleTheme } from '../lib/theme.svelte';

	interface SidebarCurriculum {
		id: string;
		name: string;
		lessonsCompleted: number;
		lessonsTotal: number;
		assignmentsCompleted: number;
		assignmentsTotal: number;
	}

	interface SidebarAssignment {
		id: number;
		title: string;
		status: string;
	}

	const navData = $derived(
		page.data as { curricula?: SidebarCurriculum[]; assignments?: SidebarAssignment[] }
	);
	const curricula = $derived(navData.curricula ?? []);
	const assignments = $derived(navData.assignments ?? []);
	const nonEmpty = $derived(curricula.filter((c) => c.assignmentsTotal > 0));
	const empty = $derived(curricula.filter((c) => c.assignmentsTotal === 0));
	const activeIsEmpty = $derived(empty.some((c) => page.params.curriculum === c.id));

	const dotColors: Record<string, string> = {
		locked: 'bg-slate-300',
		available: 'bg-blue-500',
		in_progress: 'bg-amber-500',
		completed: 'bg-emerald-500'
	};

	const dotColor = (status: string): string => dotColors[status] ?? 'bg-slate-300';

	const modeLabel = $derived(theme.mode === 'light' ? 'Light' : theme.mode === 'dark' ? 'Dark' : 'System');
</script>

<aside
	class="w-72 shrink-0 border-r border-slate-200 bg-white h-screen overflow-y-auto dark:border-slate-800 dark:bg-slate-900"
>
	<div class="flex items-center justify-between gap-2 px-4 pt-5 pb-3">
		<p class="text-[11px] font-semibold uppercase tracking-widest text-slate-400 dark:text-slate-500">
			Assignments
		</p>
		<button
			type="button"
			onclick={cycleTheme}
			aria-label="Toggle theme"
			title={`Toggle theme (current: ${modeLabel})`}
			class="flex items-center gap-1.5 rounded-full px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
		>
			{#if theme.mode === 'light'}
				<svg
					xmlns="http://www.w3.org/2000/svg"
					viewBox="0 0 20 20"
					fill="currentColor"
					class="h-3.5 w-3.5"
					aria-hidden="true"
				>
					<path
						d="M10 2a.75.75 0 0 1 .75.75v1.5a.75.75 0 0 1-1.5 0v-1.5A.75.75 0 0 1 10 2ZM10 15a.75.75 0 0 1 .75.75v1.5a.75.75 0 0 1-1.5 0v-1.5A.75.75 0 0 1 10 15ZM10 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM15.657 5.404a.75.75 0 1 0-1.06-1.06l-1.061 1.06a.75.75 0 0 0 1.06 1.06l1.06-1.06ZM6.464 14.596a.75.75 0 1 0-1.06-1.06l-1.06 1.06a.75.75 0 0 0 1.06 1.06l1.06-1.06ZM18 10a.75.75 0 0 1-.75.75h-1.5a.75.75 0 0 1 0-1.5h1.5A.75.75 0 0 1 18 10ZM5 10a.75.75 0 0 1-.75.75h-1.5a.75.75 0 0 1 0-1.5h1.5A.75.75 0 0 1 5 10ZM14.596 15.657a.75.75 0 0 0 1.06-1.06l-1.06-1.061a.75.75 0 1 0-1.06 1.06l1.06 1.06ZM5.404 6.464a.75.75 0 0 0 1.06-1.06l-1.06-1.06a.75.75 0 1 0-1.061 1.06l1.06 1.06Z"
					/>
				</svg>
			{:else if theme.mode === 'dark'}
				<svg
					xmlns="http://www.w3.org/2000/svg"
					viewBox="0 0 20 20"
					fill="currentColor"
					class="h-3.5 w-3.5"
					aria-hidden="true"
				>
					<path
						fill-rule="evenodd"
						d="M7.455 2.004a.75.75 0 0 1 .26.77 7 7 0 0 0 9.958 7.967.75.75 0 0 1 1.067.853A8.5 8.5 0 1 1 6.647 1.921a.75.75 0 0 1 .808.083Z"
						clip-rule="evenodd"
					/>
				</svg>
			{:else}
				<svg
					xmlns="http://www.w3.org/2000/svg"
					viewBox="0 0 20 20"
					fill="currentColor"
					class="h-3.5 w-3.5"
					aria-hidden="true"
				>
					<path
						fill-rule="evenodd"
						d="M2 4.25A2.25 2.25 0 0 1 4.25 2h11.5A2.25 2.25 0 0 1 18 4.25v8.5A2.25 2.25 0 0 1 15.75 15h-3.105a3.501 3.501 0 0 0 1.1 1.677A.75.75 0 0 1 13.26 18H6.74a.75.75 0 0 1-.484-1.323A3.501 3.501 0 0 0 7.355 15H4.25A2.25 2.25 0 0 1 2 12.75v-8.5Zm1.5 0a.75.75 0 0 1 .75-.75h11.5a.75.75 0 0 1 .75.75v7.5a.75.75 0 0 1-.75.75H4.25a.75.75 0 0 1-.75-.75v-7.5Z"
						clip-rule="evenodd"
					/>
				</svg>
			{/if}
			<span aria-hidden="true" class="hidden sm:inline">{modeLabel}</span>
		</button>
	</div>
	{#each nonEmpty as c (c.id)}
		<section class="px-2 pb-4">
			<a
				href={`/${c.id}`}
				class="block px-3 py-2 rounded-md text-sm font-medium {page.params.curriculum === c.id
					? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300'
					: 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'}"
			>
				{c.name}
				<span class="block text-[11px] text-slate-400 mt-0.5 dark:text-slate-500">
					{c.assignmentsCompleted}/{c.assignmentsTotal} done · {c.lessonsCompleted}/{c.lessonsTotal} lessons
				</span>
			</a>
			{#if page.params.curriculum === c.id && navData.assignments}
				<ul class="mt-1 space-y-0.5">
					{#each assignments as a (a.id)}
						<li>
							<a
								href={`/${c.id}/${a.id}`}
								class="flex items-center gap-2 px-3 py-1.5 rounded-md text-[13px] {page.params.assignment === String(a.id)
									? 'bg-indigo-50 text-indigo-700 font-medium dark:bg-indigo-950 dark:text-indigo-300'
									: 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'}"
							>
								<span
									class="h-1.5 w-1.5 shrink-0 rounded-full {dotColor(a.status)}"
								></span>
								<span class={a.status === 'completed' ? 'line-through text-slate-400 dark:text-slate-500' : ''}>
									{a.title}
								</span>
							</a>
						</li>
					{/each}
				</ul>
			{/if}
		</section>
	{/each}
	{#if empty.length > 0}
		<section class="px-2 pb-4">
			<details open={activeIsEmpty}>
				<summary
					class="px-3 py-2 text-[11px] uppercase tracking-widest text-slate-400 cursor-pointer select-none dark:text-slate-500"
				>
					No assignments ({empty.length})
				</summary>
				<ul class="mt-1 space-y-0.5">
					{#each empty as c (c.id)}
						<li>
							<a
								href={`/${c.id}`}
								class="block px-3 py-1.5 rounded-md text-[13px] {page.params.curriculum === c.id
									? 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
									: 'text-slate-400 hover:bg-slate-50 dark:text-slate-500 dark:hover:bg-slate-800'}"
							>
								{c.name}
								<span class="block text-[11px] text-slate-400 mt-0.5 dark:text-slate-500">
									{c.assignmentsCompleted}/{c.assignmentsTotal} done · {c.lessonsCompleted}/{c.lessonsTotal} lessons
								</span>
							</a>
						</li>
					{/each}
				</ul>
			</details>
		</section>
	{/if}
</aside>
