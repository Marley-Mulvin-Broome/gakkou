<script lang="ts">
	import type { WidgetProps, WidgetCurriculum, WidgetLesson } from '$lib/widgets/manifest';
	import { buildSchedule, parseIsoDateUtc } from '$lib/calendar/schedule';
	import { buildAggregate } from '$lib/calendar/aggregate';
	import {
		resolveStartTarget,
		buildStartPrompt,
		type PlanLesson
	} from '$lib/lessons/startable';
	import { untrack } from 'svelte';

	let { context, config }: WidgetProps = $props();

	const MONTH_NAMES = [
		'January',
		'February',
		'March',
		'April',
		'May',
		'June',
		'July',
		'August',
		'September',
		'October',
		'November',
		'December'
	];
	const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
	const MAX_CHIPS = 2;
	const ALL = '__all__';

	// Unified calendar item: every chip carries the curriculum it belongs to so
	// the popover never has to rely on a single focused curriculum.
	interface CalendarItem {
		lesson: WidgetLesson;
		date: string;
		curriculum: WidgetCurriculum;
	}

	function pad2(n: number): string {
		return n < 10 ? `0${n}` : String(n);
	}

	function toParts(iso: string): { y: number; m: number; d: number } {
		const [y, m, d] = iso.split('-').map(Number);
		return { y, m, d };
	}

	function isoOf(y: number, m: number, d: number): string {
		return `${y}-${pad2(m)}-${pad2(d)}`;
	}

	function weekday(iso: string): number {
		return new Date(parseIsoDateUtc(iso)).getUTCDay();
	}

	function isWeekend(iso: string): boolean {
		const wd = weekday(iso);
		return wd === 0 || wd === 6;
	}

	function daysInMonth(y: number, m: number): number {
		return new Date(Date.UTC(y, m, 0)).getUTCDate();
	}

	// Default focus: an explicit config curriculum when valid, otherwise the
	// merged "All" view.
	const defaultFocusId = $derived.by((): string => {
		const configured = config?.curriculumId;
		if (typeof configured === 'string' && context.curricula.some((c) => c.id === configured)) {
			return configured;
		}
		return ALL;
	});

	let focusId = $state<string>(untrack(() => defaultFocusId));

	$effect(() => {
		if (focusId !== ALL && !context.curricula.some((c) => c.id === focusId)) {
			focusId = defaultFocusId;
		}
	});

	const isAll = $derived(focusId === ALL);
	const focusCurriculum = $derived(
		context.curricula.find((c) => c.id === focusId) ?? null
	);

	const todayParts = $derived(toParts(context.today));

	let viewYear = $state(untrack(() => todayParts.y));
	let viewMonth = $state(untrack(() => todayParts.m));

	const viewLabel = $derived(`${MONTH_NAMES[viewMonth - 1]} ${viewYear}`);

	// 12 months of the current year for the jump dropdown.
	const monthOptions = $derived(
		MONTH_NAMES.map((name, i) => ({
			key: `${viewYear}-${pad2(i + 1)}`,
			label: `${name} ${viewYear}`,
			year: viewYear,
			month: i + 1
		}))
	);

	const curriculumById = $derived(new Map(context.curricula.map((c) => [c.id, c])));

	// Items keyed by ISO date. "All" merges every non-archived curriculum via the
	// pure aggregate helper; a single focus uses the per-curriculum schedule.
	const bucketByDate = $derived.by((): Map<string, CalendarItem[]> => {
		const map = new Map<string, CalendarItem[]>();

		if (isAll) {
			const aggregate = buildAggregate(
				context.curricula.map((curriculum) => ({
					id: curriculum.id,
					name: curriculum.name,
					deadline: curriculum.deadline,
					archived: curriculum.archived,
					lessons: curriculum.lessons
				})),
				context.today
			);
			for (const day of aggregate.days) {
				if (day.items.length === 0) continue;
				const items: CalendarItem[] = [];
				for (const entry of day.items) {
					const curriculum = curriculumById.get(entry.curriculumId);
					if (!curriculum) continue;
					const lesson = curriculum.lessons.find((l) => l.id === entry.lesson.id);
					if (!lesson) continue;
					items.push({ lesson, date: day.date, curriculum });
				}
				if (items.length > 0) map.set(day.date, items);
			}
			return map;
		}

		const curriculum = focusCurriculum;
		if (!curriculum || !curriculum.deadline) return map;
		const schedule = buildSchedule(curriculum.lessons, context.today, curriculum.deadline);
		for (const day of schedule.days) {
			if (day.items.length === 0) continue;
			const items: CalendarItem[] = [];
			for (const entry of day.items) {
				const lesson =
					curriculum.lessons.find((l) => l.id === entry.lesson.id) ??
					(entry.lesson as WidgetLesson);
				items.push({ lesson, date: day.date, curriculum });
			}
			map.set(day.date, items);
		}
		return map;
	});

	const scheduledCount = $derived.by(() => {
		let total = 0;
		for (const items of bucketByDate.values()) total += items.length;
		return total;
	});

	type FooterKind = 'none' | 'no-deadline' | 'all-complete' | 'nothing-scheduled' | 'legend';

	const footer = $derived.by((): FooterKind => {
		if (context.curricula.length === 0) return 'none';
		if (isAll) return scheduledCount === 0 ? 'nothing-scheduled' : 'legend';
		const curriculum = focusCurriculum;
		if (!curriculum) return 'none';
		if (!curriculum.deadline) return 'no-deadline';
		const remaining = curriculum.lessons.filter((l) => l.status !== 'completed').length;
		if (remaining === 0) return 'all-complete';
		return scheduledCount === 0 ? 'nothing-scheduled' : 'legend';
	});

	interface DayCell {
		key: string;
		date: string;
		day: number;
		inMonth: boolean;
		isToday: boolean;
		weekend: boolean;
		items: CalendarItem[];
	}

	const cells = $derived.by((): DayCell[] => {
		const firstWeekday = weekday(isoOf(viewYear, viewMonth, 1));
		const total = daysInMonth(viewYear, viewMonth);
		const out: DayCell[] = [];
		const totalCells = Math.ceil((firstWeekday + total) / 7) * 7;
		for (let i = 0; i < totalCells; i++) {
			const d = i - firstWeekday + 1;
			const inMonth = d >= 1 && d <= total;
			// Normalise out-of-month cells into the neighbouring month so
			// `data-date` is always a valid ISO date.
			const dt = new Date(Date.UTC(viewYear, viewMonth - 1, d));
			const iso = `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
			out.push({
				key: `${iso}-${i}`,
				date: iso,
				day: dt.getUTCDate(),
				inMonth,
				isToday: iso === context.today,
				weekend: isWeekend(iso),
				items: inMonth ? (bucketByDate.get(iso) ?? []) : []
			});
		}
		return out;
	});

	const weeks = $derived.by(() => {
		const rows: DayCell[][] = [];
		for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7));
		return rows;
	});

	function shiftMonth(delta: number) {
		let m = viewMonth + delta;
		let y = viewYear;
		if (m < 1) {
			m = 12;
			y -= 1;
		} else if (m > 12) {
			m = 1;
			y += 1;
		}
		viewMonth = m;
		viewYear = y;
	}

	let dropdownOpen = $state(false);

	function selectMonth(year: number, month: number) {
		viewYear = year;
		viewMonth = month;
		dropdownOpen = false;
	}

	interface Popup {
		lesson: WidgetLesson;
		curriculum: WidgetCurriculum;
		date: string;
		anchor: { x: number; y: number; bottom: number; right: number };
	}

	let popup = $state<Popup | null>(null);
	let popupEl = $state<HTMLElement | null>(null);
	let selectedLessonId = $state<number | null>(null);
	let copied = $state(false);
	let copyTimer: ReturnType<typeof setTimeout> | null = null;

	function openPopup(item: CalendarItem, e: MouseEvent) {
		const target = e.currentTarget as HTMLElement;
		const rect = target.getBoundingClientRect();
		popup = {
			lesson: item.lesson,
			curriculum: item.curriculum,
			date: item.date,
			// Viewport coords — the popover is `position: fixed`, so these match.
			anchor: { x: rect.left, y: rect.top, bottom: rect.bottom, right: rect.right }
		};
		selectedLessonId = item.lesson.id;
		copied = false;
	}

	function closePopup() {
		popup = null;
		popupEl = null;
		selectedLessonId = null;
		copied = false;
	}

	// Popover placement: a compact popover anchored to the LEFT of the clicked
	// chip, right edge sitting just left of the chip's left edge, top aligned
	// with the chip's top. When there is no room on the left it flips to the
	// right of the chip. `y` is clamped to keep the popover on screen.
	const POPUP_EST_W = 260;
	const POPUP_MAX_W = 260;
	const POPUP_GAP = 8;
	const POPUP_MARGIN = 12;
	const popupPos = $derived.by((): { x: number; y: number } => {
		if (!popup) return { x: 0, y: 0 };
		const vw = typeof window !== 'undefined' ? window.innerWidth : POPUP_MAX_W + POPUP_MARGIN * 2;
		const vh = typeof window !== 'undefined' ? window.innerHeight : 600;
		const w = popupEl?.offsetWidth ?? POPUP_EST_W;
		const h = popupEl?.offsetHeight ?? 260;

		// Prefer the left of the chip; flip right when the left edge would clip.
		let x = popup.anchor.x - w - POPUP_GAP;
		if (x < POPUP_MARGIN) x = popup.anchor.right + POPUP_GAP;
		// Final horizontal clamp so a flipped popover still fits.
		if (x + w > vw - POPUP_MARGIN) x = Math.max(POPUP_MARGIN, vw - w - POPUP_MARGIN);

		const y = Math.min(Math.max(popup.anchor.y, POPUP_MARGIN), vh - h - POPUP_MARGIN);
		return { x, y };
	});

	function toPlanLessons(curriculum: WidgetCurriculum): PlanLesson[] {
		return curriculum.lessons.map((lesson) => ({
			id: lesson.id,
			title: lesson.title,
			status: lesson.status,
			type: lesson.type,
			combines: lesson.combines,
			requires: lesson.requires
		}));
	}

	// The lesson the prompt will actually start: the clicked lesson if startable,
	// otherwise the nearest startable lesson.
	const startTarget = $derived.by((): PlanLesson | null => {
		if (!popup) return null;
		return resolveStartTarget(toPlanLessons(popup.curriculum), popup.lesson.id);
	});

	const promptText = $derived(
		startTarget && popup ? buildStartPrompt(popup.curriculum.name, startTarget) : ''
	);

	const targetDiffers = $derived(
		!!popup && !!startTarget && startTarget.id !== popup.lesson.id
	);

	const CORE_IDEA_MAX = 120;

	function truncateCoreIdea(text: string): string {
		if (text.length <= CORE_IDEA_MAX) return text;
		return `${text.slice(0, CORE_IDEA_MAX).trimEnd()}…`;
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

	async function copyPrompt() {
		const text = promptText;
		if (!text) return;
		try {
			if (navigator.clipboard?.writeText) {
				await navigator.clipboard.writeText(text);
			} else {
				legacyCopy(text);
			}
		} catch {
			legacyCopy(text);
		}
		copied = true;
		if (copyTimer) clearTimeout(copyTimer);
		copyTimer = setTimeout(() => (copied = false), 1600);
	}

	function statusClass(status: string): string {
		if (status === 'completed') return 'bg-emerald-100 text-emerald-800 border-emerald-200';
		if (status === 'in_progress') return 'bg-amber-100 text-amber-800 border-amber-200';
		return 'bg-indigo-100 text-indigo-800 border-indigo-200';
	}

	function statusDot(status: string): string {
		if (status === 'completed') return 'bg-emerald-500';
		if (status === 'in_progress') return 'bg-amber-500';
		return 'bg-indigo-500';
	}

	$effect(() => {
		if (!popup) return;
		const onKey = (e: KeyboardEvent) => {
			if (e.key === 'Escape') closePopup();
		};
		document.addEventListener('keydown', onKey);
		return () => document.removeEventListener('keydown', onKey);
	});
</script>

<div
	class="relative flex h-full flex-col rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
	data-testid="calendar-month-widget"
>
	<!-- Header -->
	<div class="mb-4 flex items-center justify-between gap-3">
		<button
			type="button"
			aria-label="Previous month"
			data-testid="cal-prev"
			onclick={() => shiftMonth(-1)}
			class="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-700 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
		>
			‹
		</button>

		<div class="relative flex-1 text-center">
			<button
				type="button"
				data-testid="cal-month-label"
				aria-haspopup="listbox"
				aria-expanded={dropdownOpen}
				onclick={() => (dropdownOpen = !dropdownOpen)}
				class="rounded-lg px-2 py-1 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-800"
			>
				{viewLabel} <span class="text-[10px] text-slate-400 dark:text-slate-500">▾</span>
			</button>

			{#if dropdownOpen}
				<div
					data-testid="cal-month-dropdown"
					class="absolute left-1/2 z-20 mt-1 max-h-56 w-44 -translate-x-1/2 overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg dark:border-slate-700 dark:bg-slate-900"
				>
					{#each monthOptions as option (option.key)}
						<button
							type="button"
							class="block w-full px-3 py-1.5 text-left text-xs text-slate-700 hover:bg-indigo-50 dark:text-slate-200 dark:hover:bg-slate-800"
							class:bg-indigo-100={option.year === viewYear && option.month === viewMonth}
							class:font-semibold={option.year === viewYear && option.month === viewMonth}
							onclick={() => selectMonth(option.year, option.month)}
						>
							{option.label}
						</button>
					{/each}
				</div>
			{/if}
		</div>

		<button
			type="button"
			aria-label="Next month"
			data-testid="cal-next"
			onclick={() => shiftMonth(1)}
			class="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-700 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
		>
			›
		</button>
	</div>

	<!-- Focus selector: "All" merges every curriculum, then each one individually. -->
	{#if context.curricula.length > 0}
		<select
			bind:value={focusId}
			aria-label="Focus curriculum"
			data-testid="cal-curriculum-select"
			class="mb-3 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-indigo-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
		>
			<option value={ALL}>All</option>
			{#each context.curricula as curriculum (curriculum.id)}
				<option value={curriculum.id}>
					{curriculum.name}{curriculum.deadline ? '' : ' (no deadline)'}
				</option>
			{/each}
		</select>
	{/if}

	<!-- Weekday header -->
	<div class="grid grid-cols-7 text-center text-[10px] font-medium text-slate-400 dark:text-slate-500">
		{#each WEEKDAYS as wd, i}
			<div class="{i === 0 || i === 6 ? 'text-slate-300 dark:text-slate-600' : ''} py-1.5">{wd}</div>
		{/each}
	</div>

	<!-- Month grid -->
	<div class="grid flex-1 grid-cols-7 gap-px overflow-hidden rounded-lg border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-800">
		{#each cells as cell (cell.key)}
			<div
				data-testid="cal-day"
				data-date={cell.date}
				class="flex min-h-[64px] flex-col items-stretch bg-white p-1.5 text-left align-top transition-colors dark:bg-slate-900 {cell.inMonth
					? ''
					: 'opacity-40'} {cell.weekend && cell.inMonth ? 'bg-slate-50 dark:bg-slate-800' : ''}"
			>
				<span class="mb-1 flex items-center justify-between px-0.5">
					<span
						class="inline-flex h-5 min-w-5 items-center justify-center rounded-full px-0.5 text-[11px] leading-none text-slate-600 dark:text-slate-300"
						class:bg-indigo-600={cell.isToday}
						class:font-bold={cell.isToday}
						class:text-white={cell.isToday}
					>
						{cell.day}
					</span>
					{#if cell.items.length > MAX_CHIPS}
						<span class="text-[9px] text-slate-400 dark:text-slate-500">+{cell.items.length - MAX_CHIPS}</span>
					{/if}
				</span>
				<span class="flex flex-col gap-1">
					{#each cell.items.slice(0, MAX_CHIPS) as item (item.curriculum.id + '-' + item.lesson.id)}
						<button
							type="button"
							data-testid="cal-item"
							data-curriculum-id={item.curriculum.id}
							data-lesson-id={item.lesson.id}
							data-selected={selectedLessonId === item.lesson.id ? 'true' : undefined}
							title={`L${item.lesson.id}: ${item.lesson.title}`}
							onclick={(e) => openPopup(item, e)}
							class="truncate rounded border px-1.5 py-0.5 text-left text-[10px] leading-tight {statusClass(
								item.lesson.status
							)} {selectedLessonId === item.lesson.id
								? 'ring-2 ring-indigo-500 ring-offset-1'
								: ''}"
						>
							L{item.lesson.id}
						</button>
					{/each}
				</span>
			</div>
		{/each}
	</div>

	<!-- Footer hint -->
	<div class="mt-3 text-[10px] text-slate-400 dark:text-slate-500">
		{#if footer === 'none'}
			No curricula available.
		{:else if footer === 'no-deadline'}
			<span data-testid="cal-no-deadline">No deadline set</span>
		{:else if footer === 'all-complete'}
			All lessons complete 🎉
		{:else if footer === 'nothing-scheduled'}
			<span data-testid="cal-nothing-scheduled">Nothing scheduled yet</span>
		{:else}
			<span class="inline-flex items-center gap-1">
				{#each ['pending', 'in_progress', 'completed'] as s}
					<span class="inline-flex items-center gap-0.5">
						<span class="inline-block h-1.5 w-1.5 rounded-full {statusDot(s)}"></span>
						{s.replace('_', ' ')}
					</span>
				{/each}
			</span>
		{/if}
	</div>
</div>

<!-- Detail popover, anchored to the left of the clicked event -->
{#if popup}
	<!-- Transparent layer that closes the popover on outside click. -->
	<div
		class="fixed inset-0 z-40"
		data-testid="cal-popup-outside"
		aria-hidden="true"
		onclick={closePopup}
	></div>
	<div
		bind:this={popupEl}
		class="fixed z-50 flex w-[260px] max-w-[260px] flex-col rounded-xl border border-slate-200 bg-white p-4 shadow-xl dark:border-slate-700 dark:bg-slate-900"
		style={`left: ${popupPos.x}px; top: ${popupPos.y}px;`}
		data-testid="cal-popup"
		role="dialog"
		aria-label="Lesson details"
	>
		<div class="flex items-start justify-between gap-3">
			<div>
				<span
					class="rounded-full border px-2 py-0.5 text-[10px] font-medium {statusClass(
						popup.lesson.status
					)}"
				>
					{popup.lesson.status.replace('_', ' ')}
				</span>
				<h2 class="mt-2 text-sm font-bold text-slate-900 dark:text-slate-100" data-testid="cal-popup-title">
					{popup.lesson.title}
				</h2>
				<p class="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
					{popup.curriculum.name} · Lesson {popup.lesson.id}
					{#if popup.date}· scheduled {popup.date}{/if}
				</p>
			</div>
			<button
				type="button"
				aria-label="Close"
				data-testid="cal-popup-close"
				onclick={() => closePopup()}
				class="rounded-lg px-1.5 py-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-300"
			>
				✕
			</button>
		</div>

		{#if popup.lesson.core_idea}
			<p
				class="mt-3 line-clamp-2 rounded-lg bg-slate-50 px-3 py-2 text-[11px] leading-relaxed text-slate-600 dark:bg-slate-800 dark:text-slate-300"
			>
				{truncateCoreIdea(popup.lesson.core_idea)}
			</p>
		{/if}

		<div class="mt-3 rounded-lg border border-indigo-100 bg-indigo-50/60 p-3 dark:border-indigo-900 dark:bg-indigo-950/60">
			{#if startTarget}
				<p class="text-[11px] font-semibold text-indigo-900 dark:text-indigo-200">
					🎯 Starts lesson {startTarget.id}: “{startTarget.title}”
				</p>
				{#if targetDiffers}
					<p class="mt-1 text-[10px] text-amber-700 dark:text-amber-300" data-testid="cal-target-differs">
						Lesson {popup.lesson.id} is blocked by prerequisites — the prompt will start the
						closest available lesson instead.
					</p>
				{/if}
				<code
					class="mt-2 block break-words rounded bg-white px-2 py-1.5 text-[11px] text-slate-700 dark:bg-slate-800 dark:text-slate-200"
					data-testid="cal-prompt-text">{promptText}</code
				>
			{:else}
				<p class="text-[11px] text-slate-500 dark:text-slate-400" data-testid="cal-nothing-to-start">
					Nothing to start — all lessons are complete.
				</p>
			{/if}
		</div>

		<div class="mt-3 flex items-center justify-end gap-2">
			{#if copied}
				<span class="text-xs font-semibold text-emerald-600 dark:text-emerald-400" data-testid="cal-copied">
					Copied!
				</span>
			{/if}
			<button
				type="button"
				data-testid="cal-popup-get-started"
				disabled={!startTarget}
				onclick={copyPrompt}
				class="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300"
			>
				{#if startTarget}
					Get started → L{startTarget.id}
				{:else}
					Nothing to start
				{/if}
			</button>
		</div>
	</div>
{/if}
