<script lang="ts">
	import type { ScheduleLesson, Schedule, DayBucket } from '$lib/calendar/schedule';

	interface ChipItem {
		lesson: ScheduleLesson;
		date: string;
		curriculumId?: string;
		curriculumName?: string;
	}

	interface ChipDay {
		date: string;
		items: ChipItem[];
		count: number;
	}

	interface ChipSchedule {
		days: ChipDay[];
		remaining: number;
		daysAvailable: number;
		deadlinePassed: boolean;
		allComplete: boolean;
	}

	let {
		schedule,
		today,
		windowStart,
		windowEnd,
		showCurriculum = false
	}: {
		schedule: ChipSchedule;
		today: string;
		windowStart: string;
		windowEnd: string;
		showCurriculum?: boolean;
	} = $props();

	interface DayCell {
		date: string;
		day: number;
		inWindow: boolean;
		isToday: boolean;
		bucket: ChipDay | null;
	}

	interface MonthModel {
		key: string;
		label: string;
		weeks: (DayCell | null)[][];
	}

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
	const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
	const MAX_CHIPS = 3;

	// A small palette so curricula are visually distinct when aggregating.
	const CURRICULUM_COLORS = [
		'#6366f1',
		'#0ea5e9',
		'#10b981',
		'#f59e0b',
		'#ec4899',
		'#8b5cf6',
		'#14b8a6',
		'#ef4444'
	];

	function curriculumColor(id: string | undefined): string {
		if (!id) return '#94a3b8';
		let hash = 0;
		for (let i = 0; i < id.length; i++) {
			hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
		}
		return CURRICULUM_COLORS[hash % CURRICULUM_COLORS.length];
	}

	function toParts(iso: string): { y: number; m: number; d: number } {
		const [y, m, d] = iso.split('-').map(Number);
		return { y, m, d };
	}

	function weekdayUtc(iso: string): number {
		const { y, m, d } = toParts(iso);
		return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
	}

	function isWeekend(iso: string): boolean {
		const wd = weekdayUtc(iso);
		return wd === 0 || wd === 6;
	}

	function daysInMonth(y: number, m: number): number {
		return new Date(Date.UTC(y, m, 0)).getUTCDate();
	}

	function isoOf(y: number, m: number, d: number): string {
		return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
	}

	function shortTitle(title: string): string {
		return title.length > 18 ? `${title.slice(0, 17)}…` : title;
	}

	const bucketByDate = $derived.by(() => {
		const map = new Map<string, ChipDay>();
		for (const day of schedule.days) map.set(day.date, day);
		return map;
	});

	const months = $derived.by((): MonthModel[] => {
		const start = toParts(windowStart);
		const end = toParts(windowEnd);
		const models: MonthModel[] = [];
		let y = start.y;
		let m = start.m;
		while (y < end.y || (y === end.y && m <= end.m)) {
			const total = daysInMonth(y, m);
			const firstWeekday = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
			const cells: (DayCell | null)[] = [];
			for (let i = 0; i < firstWeekday; i++) cells.push(null);
			for (let d = 1; d <= total; d++) {
				const date = isoOf(y, m, d);
				cells.push({
					date,
					day: d,
					inWindow: date >= windowStart && date <= windowEnd,
					isToday: date === today,
					bucket: bucketByDate.get(date) ?? null
				});
			}
			while (cells.length % 7 !== 0) cells.push(null);
			const weeks: (DayCell | null)[][] = [];
			for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
			models.push({ key: `${y}-${m}`, label: `${MONTH_NAMES[m - 1]} ${y}`, weeks });
			m++;
			if (m > 12) {
				m = 1;
				y++;
			}
		}
		return models;
	});

	function chipClass(status: string): string {
		if (status === 'completed') return 'bg-emerald-100 text-emerald-800 border-emerald-200';
		if (status === 'in_progress') return 'bg-amber-100 text-amber-800 border-amber-200';
		return 'bg-blue-100 text-blue-800 border-blue-200';
	}

	function chipTitle(item: ChipItem): string {
		const base = `L${item.lesson.id}: ${item.lesson.title}`;
		return showCurriculum && item.curriculumName ? `${item.curriculumName} — ${base}` : base;
	}
</script>

<div class="space-y-8" data-testid="calendar-grid">
	{#each months as month (month.key)}
		<div>
			<h3 class="mb-2 text-sm font-semibold text-slate-700 dark:text-slate-200">{month.label}</h3>
			<div class="grid grid-cols-7 text-center text-[11px] font-medium text-slate-400 dark:text-slate-500">
				{#each WEEKDAYS as wd, i}
					<div
						class="py-1"
						class:bg-slate-50={i === 0 || i === 6}
						class:dark:bg-slate-800={i === 0 || i === 6}
						class:rounded-sm={i === 0 || i === 6}
					>
						{wd}
					</div>
				{/each}
			</div>
			<div class="grid grid-cols-7 gap-px overflow-hidden rounded-lg border border-slate-200 bg-slate-200 dark:border-slate-800 dark:bg-slate-800">
				{#each month.weeks as week}
					{#each week as cell}
						{#if cell}
							<div
								class="min-h-[96px] bg-white p-1.5 dark:bg-slate-900"
								class:bg-slate-100={isWeekend(cell.date)}
								class:opacity-40={!cell.inWindow}
								data-date={cell.date}
							>
								<div class="mb-1 flex items-center justify-between">
									<span
										class="inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[11px] text-slate-600 dark:text-slate-300"
										class:bg-indigo-600={cell.isToday}
										class:font-bold={cell.isToday}
										class:text-white={cell.isToday}
									>
										{cell.day}
									</span>
									{#if cell.bucket && cell.bucket.count > 0}
										<span class="text-[10px] font-medium text-slate-400 dark:text-slate-500">{cell.bucket.count}</span>
									{/if}
								</div>
								<div class="space-y-0.5">
									{#each cell.bucket?.items.slice(0, MAX_CHIPS) ?? [] as item ((item.curriculumId ?? '') + ':' + item.lesson.id)}
										<div
											class="truncate rounded border px-1.5 py-0.5 text-[10px] leading-tight {chipClass(
												item.lesson.status
											)}"
											class:border-l-4={showCurriculum}
											style={showCurriculum ? `border-left-color: ${curriculumColor(item.curriculumId)}` : ''}
											data-testid="lesson-chip"
											data-curriculum-id={item.curriculumId ?? ''}
											title={chipTitle(item)}
										>
											{#if showCurriculum && item.curriculumName}
												<span
													class="font-semibold"
													style={`color: ${curriculumColor(item.curriculumId)}`}
												>
													{item.curriculumName.split(' ')[0]}
												</span>
											{/if}
											L{item.lesson.id}: {shortTitle(item.lesson.title)}
										</div>
									{/each}
									{#if cell.bucket && cell.bucket.count > MAX_CHIPS}
										<div class="px-1 text-[10px] text-slate-400 dark:text-slate-500">
											+{cell.bucket.count - MAX_CHIPS} more
										</div>
									{/if}
								</div>
							</div>
						{:else}
							<div class="min-h-[96px] bg-slate-50 dark:bg-slate-900"></div>
						{/if}
					{/each}
				{/each}
			</div>
		</div>
	{/each}
</div>
