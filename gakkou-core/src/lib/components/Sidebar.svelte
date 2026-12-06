<script lang="ts">
	import { page } from '$app/state';
	import { appBase } from '$lib/apps/base';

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

	const base = $derived(appBase(page.url.pathname));

	const navData = $derived(
		page.data as { curricula?: SidebarCurriculum[]; assignments?: SidebarAssignment[] }
	);
	const curricula = $derived(navData.curricula ?? []);
	const assignments = $derived(navData.assignments ?? []);

	const dotColors: Record<string, string> = {
		locked: 'bg-slate-300',
		available: 'bg-blue-500',
		in_progress: 'bg-amber-500',
		completed: 'bg-emerald-500'
	};

	const dotColor = (status: string): string => dotColors[status] ?? 'bg-slate-300';
</script>

<aside class="w-72 shrink-0 border-r border-slate-200 bg-white h-screen overflow-y-auto dark:border-slate-800 dark:bg-slate-900">
	<div class="px-4 pt-5 pb-3">
		<p class="text-[11px] font-semibold uppercase tracking-widest text-slate-400 dark:text-slate-500">Assignments</p>
	</div>
	{#each curricula as c (c.id)}
		<section class="px-2 pb-4">
			<a
				href={`${base}/${c.id}`}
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
								href={`${base}/${c.id}/${a.id}`}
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
</aside>
