<script lang="ts">
	import { untrack } from 'svelte';
	import { Pane, PaneGroup, PaneResizer } from 'paneforge';
	import { EditorView, keymap } from '@codemirror/view';
	import { EditorState, Prec } from '@codemirror/state';
	import { markdown } from '@codemirror/lang-markdown';
	import MarkdownView from './MarkdownView.svelte';
	import PreviewToggle from './PreviewToggle.svelte';

	type FileEntry = { name: string; frontMatter: Record<string, any> | null };
	type PromptMode = 'rendered' | 'source';
	type SaveState = 'idle' | 'saving' | 'saved' | 'error';
	type Tab = 'prompt' | 'answer';

	let {
		promptBody,
		promptRaw,
		answer,
		files,
		status,
		onsave,
		class: className
	}: {
		promptBody: string;
		promptRaw: string;
		answer: string;
		files: FileEntry[];
		status: string;
		onsave: (text: string) => Promise<void>;
		class?: string;
	} = $props();

	let preview = $state(false);
	let promptMode = $state<PromptMode>('rendered');
	let saveState = $state<SaveState>('idle');
	let activeTab = $state<Tab>('prompt');
	let splitSize = $state(readStoredSplit());
	function readStoredSplit(): number {
		if (typeof window === 'undefined') return 55;
		const stored = Number(localStorage.getItem('split-ratio'));
		return Number.isFinite(stored) && stored > 0 && stored < 100 ? stored : 55;
	}

	function snapshotAnswer(): string {
		return answer;
	}

	let editorText = $state(snapshotAnswer());
	let editorHost: HTMLDivElement | null = $state(null);

	let view: EditorView | null = null;
	let lastLoaded = snapshotAnswer();
	let saveTimer: ReturnType<typeof setTimeout> | null = null;
	let applyingExternal = false;

	const readmeFrontMatter = $derived(
		files.find((file) => file.name === 'README.md')?.frontMatter ?? null
	);
	const readmeScore = $derived(readmeFrontMatter?.score ?? null);

	const writingTheme = EditorView.theme({
		'&': {
			height: '100%',
			backgroundColor: 'transparent'
		},
		'.cm-content': {
			fontSize: '14px',
			lineHeight: '1.7',
			padding: '1rem 1.25rem',
			caretColor: '#4f46e5'
		},
		'.cm-scroller': {
			backgroundColor: 'transparent'
		},
		'.cm-gutters': {
			display: 'none'
		},
		'.cm-focused': {
			outline: 'none'
		},
		'.dark & .cm-content': {
			caretColor: '#818cf8',
			color: '#e2e8f0'
		},
		'.dark & .cm-scroller': {
			color: '#e2e8f0'
		}
	});

	const tabBlurKeymap = Prec.high(
		keymap.of([
			{
				key: 'Tab',
				run: (v: EditorView) => {
					(v.contentDOM.parentElement?.closest('.cm-editor') as HTMLElement | null)?.blur();
					return true;
				}
			}
		])
	);

	const focusHandler = EditorView.domEventHandlers({
		focus: () => {
			activeTab = 'answer';
		}
	});

	const updateListener = EditorView.updateListener.of((update) => {
		if (!update.docChanged) return;
		editorText = update.state.doc.toString();
		if (applyingExternal) {
			applyingExternal = false;
			return;
		}
		scheduleSave();
	});

	function scheduleSave(): void {
		if (saveTimer !== null) clearTimeout(saveTimer);
		saveTimer = setTimeout(() => {
			saveTimer = null;
			void performSave();
		}, 800);
	}

	async function performSave(): Promise<void> {
		const text = editorText;
		saveState = 'saving';
		try {
			await onsave(text);
			lastLoaded = text;
			saveState = 'saved';
		} catch {
			saveState = 'error';
		}
	}

	function togglePreview(): void {
		preview = !preview;
	}

	function togglePromptMode(): void {
		promptMode = promptMode === 'rendered' ? 'source' : 'rendered';
	}

	function selectTab(tab: Tab): void {
		activeTab = tab;
		if (tab === 'answer') {
			view?.focus();
		} else if (view?.hasFocus) {
			view.contentDOM.blur();
		}
	}

	function handlePaneResize(size: number): void {
		splitSize = size;
		localStorage.setItem('split-ratio', String(size));
	}

	function handleKey(event: KeyboardEvent): void {
		if ((event.ctrlKey || event.metaKey) && event.shiftKey && (event.key === 'p' || event.key === 'P')) {
			event.preventDefault();
			preview = !preview;
		}
	}

	$effect(() => {
		if (editorHost === null) return;
		const v = new EditorView({
			parent: editorHost,
			state: EditorState.create({
				doc: untrack(() => editorText),
				extensions: [
					markdown(),
					EditorView.lineWrapping,
					writingTheme,
					tabBlurKeymap,
					focusHandler,
					updateListener
				]
			})
		});
		view = v;
		return () => {
			view = null;
			if (saveTimer !== null) {
				clearTimeout(saveTimer);
				saveTimer = null;
				void performSave();
			}
			v.destroy();
		};
	});

	$effect(() => {
		const incoming = answer;
		if (incoming === lastLoaded) return;
		lastLoaded = incoming;
		if (view !== null) {
			applyingExternal = true;
			view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: incoming } });
		} else {
			editorText = incoming;
		}
	});
</script>

<svelte:window onkeydown={handleKey} />

<div class="flex h-full flex-col {className ?? ''}">
	<div class="flex items-center justify-between border-b border-slate-200 bg-white px-4 dark:border-slate-800 dark:bg-slate-900">
		<div class="flex items-center">
			<button
				type="button"
				onclick={() => selectTab('prompt')}
				class="px-3 py-2.5 text-sm border-b-2 -mb-px {activeTab === 'prompt'
					? 'border-indigo-600 text-indigo-700 font-medium dark:border-indigo-400 dark:text-indigo-400'
					: 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'}"
			>
				Assignment
			</button>
			<button
				type="button"
				onclick={() => selectTab('answer')}
				class="px-3 py-2.5 text-sm border-b-2 -mb-px {activeTab === 'answer'
					? 'border-indigo-600 text-indigo-700 font-medium dark:border-indigo-400 dark:text-indigo-400'
					: 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'}"
			>
				My answer
			</button>
		</div>
		<div class="flex items-center gap-2">
			{#if readmeFrontMatter !== null}
				<span class="text-[11px] rounded-full px-2.5 py-0.5 bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400">
					status: {status}
				</span>
				{#if readmeScore !== null && readmeScore !== ''}
					<span class="text-[11px] rounded-full px-2.5 py-0.5 bg-emerald-50 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-300">
						score: {readmeScore}
					</span>
				{/if}
			{/if}
		</div>
	</div>
	<div class="flex-1 min-h-0">
		<PaneGroup direction="horizontal" class="h-full">
			<Pane defaultSize={splitSize} minSize={25} class="relative" onResize={handlePaneResize}>
				<div class="h-full overflow-auto p-6">
					{#if promptMode === 'rendered'}
						<MarkdownView markdown={promptBody} />
					{:else}
						<pre class="whitespace-pre-wrap text-xs leading-relaxed text-slate-600 dark:text-slate-300">{promptRaw}</pre>
					{/if}
				</div>
				<button
					type="button"
					onclick={togglePromptMode}
					class="absolute top-2 right-3 z-10 text-xs font-medium text-slate-400 hover:text-indigo-600 hover:underline dark:text-slate-400 dark:hover:text-indigo-400"
				>
					{promptMode === 'rendered' ? 'Source' : 'Rendered'}
				</button>
			</Pane>
			<PaneResizer
				class="w-1.5 shrink-0 cursor-col-resize bg-transparent transition-colors hover:bg-indigo-300 dark:hover:bg-indigo-800"
			/>
			<Pane defaultSize={100 - splitSize} minSize={25}>
				<div class="flex h-full flex-col dark:bg-slate-900">
					<div
						class="h-10 shrink-0 flex items-center justify-between border-b border-slate-200 px-3 dark:border-slate-800"
					>
						<div class="flex items-center gap-2">
							<span class="text-[11px] font-semibold uppercase tracking-widest text-slate-400 dark:text-slate-500">
								My answer
							</span>
							{#if saveState === 'saving'}
								<span class="text-[11px] text-slate-400 dark:text-slate-500">Saving…</span>
							{:else if saveState === 'saved'}
								<span class="text-[11px] text-emerald-600 dark:text-emerald-400">Saved</span>
							{:else if saveState === 'error'}
								<span class="text-[11px] text-red-500 dark:text-red-400">Save failed</span>
							{:else}
								<span class="text-[11px]"></span>
							{/if}
						</div>
						<PreviewToggle pressed={preview} ontoggle={togglePreview} />
					</div>
					<div data-testid="answer-pane" class="flex-1 min-h-0 overflow-auto dark:bg-slate-900">
						{#if preview}
							<MarkdownView markdown={editorText} class="p-6" />
						{:else}
							<div bind:this={editorHost} data-testid="editor-host" class="h-full dark:bg-slate-900"></div>
						{/if}
					</div>
				</div>
			</Pane>
		</PaneGroup>
	</div>
</div>
