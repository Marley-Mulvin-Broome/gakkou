<script lang="ts">
	import type { WidgetProps } from '$lib/widgets/manifest';
	import { buildTodoList, type TodoCurriculum, type TodoTask } from '$lib/tasks/todo';

	let { context }: WidgetProps = $props();

	const PAGE = 5;

	const tasks = $derived(
		buildTodoList(
			context.curricula.map((curriculum) => ({
				...curriculum,
				assignments: curriculum.assignments ?? []
			})) as TodoCurriculum[],
			context.today
		)
	);

	let visibleCount = $state(PAGE);
	let copiedId = $state<string | null>(null);
	let copyTimer: ReturnType<typeof setTimeout> | null = null;

	const visible = $derived(tasks.slice(0, visibleCount));
	const hasMore = $derived(tasks.length > PAGE);
	const allShown = $derived(visibleCount >= tasks.length);

	function showMore() {
		visibleCount = allShown ? PAGE : visibleCount + PAGE;
	}

	function legacyCopy(text: string) {
		const area = document.createElement('textarea');
		area.value = text;
		area.setAttribute('readonly', '');
		area.style.position = 'fixed';
		area.style.opacity = '0';
		document.body.appendChild(area);
		area.select();
		try {
			document.execCommand('copy');
		} finally {
			document.body.removeChild(area);
		}
	}

	async function copyTask(task: TodoTask) {
		try {
			if (navigator.clipboard?.writeText) {
				await navigator.clipboard.writeText(task.startPrompt);
			} else {
				legacyCopy(task.startPrompt);
			}
		} catch {
			legacyCopy(task.startPrompt);
		}
		copiedId = task.id;
		if (copyTimer) clearTimeout(copyTimer);
		copyTimer = setTimeout(() => (copiedId = null), 1600);
	}

	function accent(task: TodoTask): { card: string; badge: string; bar: string } {
		if (task.status === 'in_progress') {
			return {
				card: 'border-indigo-200 hover:border-indigo-300 bg-indigo-50/40 dark:border-indigo-800 dark:hover:border-indigo-600 dark:bg-indigo-950/40',
				badge: 'bg-indigo-100 text-indigo-700 border-indigo-200 dark:bg-indigo-950 dark:text-indigo-300 dark:border-indigo-800',
				bar: 'bg-indigo-500'
			};
		}
		if (task.overdue) {
			return {
				card: 'border-red-200 hover:border-red-300 bg-red-50/40 dark:border-red-900 dark:hover:border-red-700 dark:bg-red-950/40',
				badge: 'bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-900',
				bar: 'bg-red-500'
			};
		}
		if (task.dueSoon) {
			return {
				card: 'border-amber-200 hover:border-amber-300 bg-amber-50/40 dark:border-amber-900 dark:hover:border-amber-700 dark:bg-amber-950/40',
				badge: 'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-900',
				bar: 'bg-amber-500'
			};
		}
		return {
			card: 'border-slate-200 hover:border-slate-300 bg-white dark:border-slate-800 dark:hover:border-slate-700 dark:bg-slate-900',
			badge: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
			bar: 'bg-slate-300'
		};
	}
</script>

<div
	class="flex h-full flex-col rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
	data-testid="todo-widget"
>
	<div class="mb-4 flex items-baseline justify-between gap-3">
		<h2 class="text-lg font-bold text-slate-900 dark:text-slate-100">Next tasks</h2>
		<span class="text-xs font-medium text-slate-400 dark:text-slate-500" data-testid="todo-count">
			{tasks.length} {tasks.length === 1 ? 'task' : 'tasks'}
		</span>
	</div>

	{#if tasks.length === 0}
		<p class="mt-2 text-sm text-slate-500 dark:text-slate-400" data-testid="todo-empty">You're all caught up 🎉</p>
	{:else}
		<ul class="flex flex-col gap-2">
			{#each visible as task (task.id)}
				{@const styles = accent(task)}
				<li>
					<button
						type="button"
						data-testid="todo-card"
						data-task-id={task.id}
						title={task.startPrompt}
						onclick={() => copyTask(task)}
						class="group flex w-full items-stretch gap-3 overflow-hidden rounded-lg border text-left transition-colors {styles.card}"
					>
						<span class="w-1 shrink-0 {styles.bar}"></span>
						<span class="flex min-w-0 flex-1 flex-col gap-1 py-2 pr-3">
							<span class="flex items-center gap-2">
								<span
									class="shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold {styles.badge}"
									data-testid="todo-kind"
								>
									{task.kind === 'lesson' ? 'Lesson' : 'Assignment'}
								</span>
								<span class="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{task.title}</span>
							</span>
							<span class="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
								<span class="truncate">{task.curriculumName}</span>
								<span class="text-slate-300 dark:text-slate-600">·</span>
								<span
									class="shrink-0 font-medium {task.overdue
										? 'text-red-600 dark:text-red-400'
										: task.dueSoon
											? 'text-amber-600 dark:text-amber-400'
											: task.status === 'in_progress'
												? 'text-indigo-600 dark:text-indigo-400'
												: 'text-slate-500 dark:text-slate-400'}"
									data-testid="todo-reason"
								>
									{task.reason}
								</span>
							</span>
							<span
								class="hidden truncate rounded bg-slate-50 px-2 py-0.5 font-mono text-[10px] text-slate-500 group-hover:block dark:bg-slate-800 dark:text-slate-400"
							>
								{task.startPrompt}
							</span>
						</span>
						{#if copiedId === task.id}
							<span
								class="shrink-0 self-center pr-3 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400"
								data-testid="todo-copied"
							>
								Copied!
							</span>
						{/if}
					</button>
				</li>
			{/each}
		</ul>

		{#if hasMore}
			<button
				type="button"
				data-testid="todo-show-more"
				onclick={showMore}
				class="mt-3 w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
			>
				{allShown ? 'Show less' : 'Show next 5'}
			</button>
		{/if}
	{/if}
</div>
