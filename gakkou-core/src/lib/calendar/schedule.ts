export interface ScheduleLesson {
	id: number;
	title: string;
	status: string;
}

export interface ScheduledItem {
	lesson: ScheduleLesson;
	date: string;
}

export interface DayBucket {
	date: string;
	items: ScheduledItem[];
	count: number;
}

export interface Schedule {
	days: DayBucket[];
	remaining: number;
	daysAvailable: number;
	deadlinePassed: boolean;
	allComplete: boolean;
}

const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function pad2(n: number): string {
	return n < 10 ? `0${n}` : String(n);
}

function formatUtc(epochMs: number): string {
	const d = new Date(epochMs);
	return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

export function isIsoDate(s: string): boolean {
	if (typeof s !== 'string') return false;
	const m = ISO_RE.exec(s);
	if (!m) return false;
	const year = Number(m[1]);
	const month = Number(m[2]);
	const day = Number(m[3]);
	if (month < 1 || month > 12) return false;
	if (day < 1) return false;
	const probe = new Date(Date.UTC(year, month - 1, day));
	return (
		probe.getUTCFullYear() === year &&
		probe.getUTCMonth() === month - 1 &&
		probe.getUTCDate() === day
	);
}

export function parseIsoDateUtc(s: string): number {
	if (!isIsoDate(s)) {
		throw new Error(`invalid ISO date: ${s}`);
	}
	const [year, month, day] = s.split('-').map(Number);
	return Date.UTC(year, month - 1, day);
}

export function daysBetween(a: string, b: string): number {
	const diff = parseIsoDateUtc(b) - parseIsoDateUtc(a);
	return Math.round(diff / 86400000);
}

export function addDays(s: string, n: number): string {
	return formatUtc(parseIsoDateUtc(s) + n * 86400000);
}

export function distributeEvenly(n: number, days: number): number[] {
	const counts = new Array<number>(Math.max(0, days)).fill(0);
	if (n <= 0 || days <= 0) return counts;
	const base = Math.floor(n / days);
	let remainder = n - base * days;
	for (let i = 0; i < days; i++) {
		counts[i] = base + (remainder > 0 ? 1 : 0);
		if (remainder > 0) remainder--;
	}
	return counts;
}

export function buildSchedule(
	lessons: ScheduleLesson[],
	today: string,
	deadline: string
): Schedule {
	const remainingLessons = lessons.filter((lesson) => lesson.status !== 'completed');
	const remaining = remainingLessons.length;

	if (!isIsoDate(today) || !isIsoDate(deadline)) {
		return {
			days: [],
			remaining,
			daysAvailable: 0,
			deadlinePassed: false,
			allComplete: remaining === 0
		};
	}

	const span = daysBetween(today, deadline);

	if (span < 0) {
		return {
			days: [],
			remaining,
			daysAvailable: 0,
			deadlinePassed: true,
			allComplete: remaining === 0
		};
	}

	const daysAvailable = span + 1;

	const days: DayBucket[] = [];
	for (let d = 0; d < daysAvailable; d++) {
		days.push({ date: addDays(today, d), items: [], count: 0 });
	}

	if (remaining === 0) {
		return {
			days,
			remaining: 0,
			daysAvailable,
			deadlinePassed: false,
			allComplete: true
		};
	}

	for (let i = 0; i < remainingLessons.length; i++) {
		const dayIndex = Math.floor((i * daysAvailable) / remainingLessons.length);
		const bucket = days[dayIndex];
		bucket.items.push({ lesson: remainingLessons[i], date: bucket.date });
		bucket.count += 1;
	}

	return {
		days,
		remaining,
		daysAvailable,
		deadlinePassed: false,
		allComplete: false
	};
}
