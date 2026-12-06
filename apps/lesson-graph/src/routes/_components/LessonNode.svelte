<script lang="ts">
	import { Handle, Position } from '@xyflow/svelte';
	import type { Node, NodeProps } from '@xyflow/svelte';

	interface LessonData extends Record<string, unknown> {
		label: string;
		title: string;
		status: string;
		core_idea: string;
		milestone: boolean;
		moduleLabel: string;
	}

	let { data, id }: NodeProps<Node<LessonData>> = $props();

	const statusColor: Record<string, string> = {
		completed: '#10b981',
		in_progress: '#f59e0b',
		pending: '#3b82f6'
	};

	const color = $derived(statusColor[data.status] ?? '#94a3b8');
	const tooltip = $derived(`L${id}: ${data.title} (${data.status})\n${data.core_idea}`);
</script>

{#if data.milestone}
	<div
		data-testid="milestone-node"
		title={tooltip}
		class="min-w-[210px] max-w-[240px] rounded-xl border-2 border-dashed bg-white px-4 py-3 shadow-sm dark:bg-slate-900"
		style="border-color: {color};"
	>
		<div class="mb-0.5 flex items-center gap-1.5">
			<span class="rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white" style="background-color: {color};">
				Milestone
			</span>
		</div>
		<div class="text-sm font-semibold leading-snug text-slate-800 dark:text-slate-100">{data.title}</div>
		{#if data.core_idea}
			<div class="mt-1 text-[11px] leading-snug text-slate-500 dark:text-slate-400">{data.core_idea}</div>
		{/if}
		<Handle type="target" position={Position.Left} />
	</div>
{:else}
	<div
		data-testid="lesson-node"
		title={tooltip}
		class="min-w-[180px] max-w-[220px] rounded-lg px-4 py-3 text-white shadow-sm"
		style="background-color: {color};"
	>
		<div class="text-[11px] font-bold opacity-90">L{id}</div>
		<div class="text-sm font-semibold leading-snug">{data.title}</div>
		<Handle type="source" position={Position.Right} />
		<Handle type="target" position={Position.Left} />
	</div>
{/if}
