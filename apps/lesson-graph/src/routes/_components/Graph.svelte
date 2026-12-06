<script lang="ts">
	import '@xyflow/svelte/dist/style.css';
	import { SvelteFlow, Background, BackgroundVariant, Controls, MiniMap, MarkerType } from '@xyflow/svelte';
	import { Graph as DagreGraph, layout as dagreLayout } from '@dagrejs/dagre';
	import type { Node, Edge } from '@xyflow/svelte';
	import LessonNode from './LessonNode.svelte';
	import DagreEdge from './DagreEdge.svelte';
	import type { GraphLesson } from './types';

	let { lessons }: { lessons: GraphLesson[] } = $props();

	const nodeTypes = {
		lesson: LessonNode
	};

	const edgeTypes = {
		dagre: DagreEdge
	};

	const STATUS_COLOR: Record<string, string> = {
		completed: '#10b981',
		in_progress: '#f59e0b',
		pending: '#3b82f6'
	};

	const statusColor = (s: string): string => STATUS_COLOR[s] ?? '#94a3b8';

	interface Module {
		label: string;
		lessons: GraphLesson[];
	}

	function buildModules(items: GraphLesson[]): Module[] {
		const modules: Module[] = [];
		let current: GraphLesson[] = [];
		for (const lesson of items) {
			current.push(lesson);
			if (lesson.type === 'combined') {
				modules.push({ label: `Module ${modules.length + 1}`, lessons: current });
				current = [];
			}
		}
		if (current.length > 0) {
			modules.push({ label: `Module ${modules.length + 1}`, lessons: current });
		}
		return modules;
	}

	const modules = $derived(buildModules(lessons));

	// Node dimensions used by dagre for overlap-free layout.
	const UNIT_W = 220;
	const UNIT_H = 76;
	const MILESTONE_W = 250;
	const MILESTONE_H = 96;
	const MODULE_GAP = 140;

	interface FlowNodeData extends Record<string, unknown> {
		label: string;
		title: string;
		status: string;
		core_idea: string;
		milestone: boolean;
		moduleLabel: string;
	}

	const nodes = $derived.by((): Node<FlowNodeData>[] => {
		const result: Node<FlowNodeData>[] = [];
		for (const module of modules) {
			for (const lesson of module.lessons) {
				const milestone = lesson.type === 'combined';
				result.push({
					id: String(lesson.id),
					type: 'lesson',
					position: { x: 0, y: 0 },
					data: {
						label: lesson.title,
						title: lesson.title,
						status: lesson.status,
						core_idea: lesson.core_idea,
						milestone,
						moduleLabel: module.label
					}
				});
			}
		}
		return result;
	});

	const edges = $derived.by((): Edge[] => {
		const result: Edge[] = [];
		for (const module of modules) {
			// Implicit progression: unit lessons flow left-to-right within a module.
			const units = module.lessons.filter((l) => l.type !== 'combined');
			for (let i = 0; i < units.length - 1; i++) {
				result.push({
					id: `e-progress-${units[i].id}-${units[i + 1].id}`,
					source: String(units[i].id),
					target: String(units[i + 1].id),
					type: 'dagre',
					data: { kind: 'progress' },
					markerEnd: { type: MarkerType.ArrowClosed, color: '#94a3b8', width: 14, height: 14 }
				});
			}
			// Milestone ← its reviewed lessons.
			for (const lesson of module.lessons) {
				if (lesson.type !== 'combined') continue;
				for (const sourceId of lesson.combines) {
					result.push({
						id: `e-review-${sourceId}-${lesson.id}`,
						source: String(sourceId),
						target: String(lesson.id),
						type: 'dagre',
						data: { kind: 'review' },
						markerEnd: { type: MarkerType.ArrowClosed, color: '#94a3b8', width: 14, height: 14 }
					});
				}
			}
		}
		return result;
	});

	// Run dagre layout per module, then stack the modules vertically so the
	// curriculum order is preserved top-to-bottom. Within a module, dagre gives a
	// clean left-to-right (rankdir LR) layout with overlap-free, layered edges.
	function layoutModule(
		lessons: GraphLesson[],
		yOffset: number
	): { positions: Map<string, { x: number; y: number }>; width: number; height: number } {
		const graph = new DagreGraph({ directed: true });
		graph.setDefaultEdgeLabel(() => ({}));

		for (const lesson of lessons) {
			const milestone = lesson.type === 'combined';
			graph.setNode(String(lesson.id), {
				width: milestone ? MILESTONE_W : UNIT_W,
				height: milestone ? MILESTONE_H : UNIT_H
			});
		}

		// Progression: consecutive units flow left-to-right.
		const units = lessons.filter((l) => l.type !== 'combined');
		for (let i = 0; i < units.length - 1; i++) {
			graph.setEdge(String(units[i].id), String(units[i + 1].id));
		}

		// Milestone ← its reviewed lessons.
		for (const lesson of lessons) {
			if (lesson.type !== 'combined') continue;
			for (const sourceId of lesson.combines) {
				if (graph.hasNode(String(sourceId))) {
					graph.setEdge(String(sourceId), String(lesson.id));
				}
			}
		}

		graph.setGraph({
			rankdir: 'LR',
			nodesep: 40,
			ranksep: 130,
			marginx: 0,
			marginy: 0,
			ranker: 'network-simplex'
		});

		dagreLayout(graph);

		const positions = new Map<string, { x: number; y: number }>();
		let minX = Infinity;
		for (const lesson of lessons) {
			const label = graph.node(String(lesson.id));
			const milestone = lesson.type === 'combined';
			const d = milestone ? { width: MILESTONE_W, height: MILESTONE_H } : { width: UNIT_W, height: UNIT_H };
			const x = label.x - d.width / 2;
			const y = label.y - d.height / 2 + yOffset;
			positions.set(String(lesson.id), { x, y });
			minX = Math.min(minX, x);
		}

		// Normalise so each module starts at x=0 (its own local origin).
		for (const [id, p] of positions) {
			positions.set(id, { x: p.x - minX, y: p.y });
		}

		const width = (graph.graph().width ?? 0);
		const height = (graph.graph().height ?? 0);

		return { positions, width, height };
	}

	const laidOut = $derived.by((): { nodes: Node<FlowNodeData>[]; width: number; height: number } => {
		let yCursor = 0;
		const positioned: Node<FlowNodeData>[] = [];
		let maxWidth = 0;

		for (const module of modules) {
			const { positions, width, height } = layoutModule(module.lessons, yCursor);
			for (const node of nodes) {
				const p = positions.get(node.id);
				if (p) {
					positioned.push({ ...node, position: { x: p.x, y: p.y } });
				}
			}
			maxWidth = Math.max(maxWidth, width);
			yCursor += height + MODULE_GAP;
		}

		return { nodes: positioned, width: maxWidth, height: Math.max(yCursor - MODULE_GAP, 0) };
	});

	let mounted = $state(false);
	$effect(() => {
		mounted = true;
	});
</script>

<div class="h-[70vh] w-full dark:bg-slate-900">
	{#if mounted}
		<SvelteFlow
			nodes={laidOut.nodes}
			edges={edges}
			{nodeTypes}
			{edgeTypes}
			fitView
			fitViewOptions={{ padding: 0.2, maxZoom: 1 }}
			minZoom={0.2}
			maxZoom={2}
			nodesDraggable={false}
			nodesConnectable={false}
			elementsSelectable={false}
			proOptions={{ hideAttribution: true }}
			colorMode="light"
		>
			<Background variant={BackgroundVariant.Dots} gap={24} size={1} bgColor="#ffffff" patternColor="#e2e8f0" />
			<Controls showLock={false} position="bottom-left" />
			<MiniMap
				pannable
				zoomable
				position="bottom-right"
				nodeColor={(n) => statusColor((n.data as FlowNodeData).status)}
				nodeStrokeColor={(n) => statusColor((n.data as FlowNodeData).status)}
				maskColor="rgba(148, 163, 184, 0.12)"
			/>
		</SvelteFlow>
	{/if}
</div>
