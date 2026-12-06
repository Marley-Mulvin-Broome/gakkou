<script lang="ts">
	import type { PageData } from './$types';
	import { resolveWidgetComponent } from '$lib/widgets/registry';
	import type { WidgetContext, WidgetSize } from '$lib/widgets/manifest';

	let { data }: { data: PageData } = $props();

	const context: WidgetContext = $derived({
		today: data.today,
		apps: data.apps,
		curricula: data.curricula
	});

	const spanClasses: Record<WidgetSize, string> = {
		small: 'w-full md:w-1/4',
		medium: 'w-full md:w-1/2',
		large: 'w-full'
	};
</script>

<div class="mx-auto max-w-5xl px-6 py-10">
	<h1 class="mb-1 text-2xl font-bold text-slate-900 dark:text-slate-100">gakkou</h1>
	<p class="mb-6 text-sm text-slate-500 dark:text-slate-400">Your learning dashboard.</p>

	<div data-testid="widget-grid" class="flex flex-wrap justify-center gap-4">
		{#each data.widgets as descriptor (descriptor.id)}
			{@const Widget = resolveWidgetComponent(descriptor)}
			{#if Widget}
				<div data-widget-id={descriptor.id} class={spanClasses[descriptor.size]}>
					<Widget size={descriptor.size} {context} config={descriptor.config} />
				</div>
			{/if}
		{/each}
	</div>
</div>
