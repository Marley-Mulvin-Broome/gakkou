<script lang="ts">
	import { BaseEdge, getSmoothStepPath, type EdgeProps } from '@xyflow/svelte';

	let {
		sourceX,
		sourceY,
		targetX,
		targetY,
		sourcePosition,
		targetPosition,
		data,
		markerEnd,
		style,
		interactionWidth
	}: EdgeProps = $props();

	const [path, labelX, labelY] = $derived(
		getSmoothStepPath({
			sourceX,
			sourceY,
			sourcePosition,
			targetX,
			targetY,
			targetPosition,
			borderRadius: 10,
			offset: 20
		})
	);

	const kind = $derived((data as { kind?: string } | undefined)?.kind ?? 'review');
	const isReview = $derived(kind === 'review');
</script>

<BaseEdge
	{path}
	{labelX}
	{labelY}
	{markerEnd}
	{style}
	{interactionWidth}
	label={isReview ? 'reviews' : undefined}
	labelStyle="fill: #94a3b8; font-size: 9px; text-transform: uppercase; letter-spacing: 0.05em;"
/>
