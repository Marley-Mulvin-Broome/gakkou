import { describe, it, expect } from 'vitest';
import {
	buildSchedule,
	distributeEvenly,
	addDays,
	daysBetween,
	isIsoDate,
	parseIsoDateUtc,
	type ScheduleLesson
} from './schedule';

const TODAY = '2026-10-01';

function lessons(count: number, status = 'pending', startId = 1): ScheduleLesson[] {
	return Array.from({ length: count }, (_, i) => ({
		id: startId + i,
		title: `Lesson ${startId + i}`,
		status
	}));
}

function allDates(schedule: ReturnType<typeof buildSchedule>): string[] {
	return schedule.days.flatMap((day) => day.items.map((item) => item.date));
}

describe('buildSchedule', () => {
	it('1. all lessons completed -> allComplete, no remaining, empty buckets', () => {
		const schedule = buildSchedule(lessons(5, 'completed'), TODAY, '2026-10-10');
		expect(schedule.allComplete).toBe(true);
		expect(schedule.remaining).toBe(0);
		expect(schedule.deadlinePassed).toBe(false);
		expect(schedule.daysAvailable).toBe(10);
		expect(schedule.days).toHaveLength(10);
		for (const day of schedule.days) {
			expect(day.count).toBe(0);
			expect(day.items).toEqual([]);
		}
		expect(schedule.days[0].date).toBe(TODAY);
		expect(schedule.days[9].date).toBe('2026-10-10');
	});

	it('2. deadline === today -> one available day, all remaining scheduled today', () => {
		const schedule = buildSchedule(lessons(4), TODAY, TODAY);
		expect(schedule.daysAvailable).toBe(1);
		expect(schedule.deadlinePassed).toBe(false);
		expect(schedule.days).toHaveLength(1);
		expect(schedule.days[0].date).toBe(TODAY);
		expect(schedule.days[0].count).toBe(4);
		expect(schedule.days[0].items.map((i) => i.lesson.id)).toEqual([1, 2, 3, 4]);
	});

	it('3. deadline in the past -> deadlinePassed, empty days, remaining counted', () => {
		const schedule = buildSchedule(lessons(5), TODAY, '2026-09-25');
		expect(schedule.deadlinePassed).toBe(true);
		expect(schedule.days).toEqual([]);
		expect(schedule.daysAvailable).toBe(0);
		expect(schedule.remaining).toBe(5);
		expect(schedule.allComplete).toBe(false);
	});

	it('4. remaining === daysAvailable -> exactly one lesson per day, contiguous', () => {
		const schedule = buildSchedule(lessons(5), TODAY, '2026-10-05');
		expect(schedule.daysAvailable).toBe(5);
		expect(schedule.days.map((d) => d.count)).toEqual([1, 1, 1, 1, 1]);
		const ids = schedule.days.flatMap((d) => d.items.map((i) => i.lesson.id));
		expect(ids).toEqual([1, 2, 3, 4, 5]);
		// Contiguous dates today..deadline.
		expect(schedule.days.map((d) => d.date)).toEqual([
			'2026-10-01',
			'2026-10-02',
			'2026-10-03',
			'2026-10-04',
			'2026-10-05'
		]);
	});

	it('5. remaining > daysAvailable -> counts sum, none after deadline, front-loaded', () => {
		const schedule = buildSchedule(lessons(42), TODAY, '2026-10-06');
		expect(schedule.daysAvailable).toBe(6);
		const counts = schedule.days.map((d) => d.count);
		expect(counts.reduce((a, b) => a + b, 0)).toBe(42);
		expect(counts).toEqual([7, 7, 7, 7, 7, 7]);
		// Every distribution entry is at least floor(42/6).
		for (const c of counts) expect(c).toBeGreaterThanOrEqual(Math.floor(42 / 6));
		// First day gets the most (or is tied for it).
		expect(counts[0]).toBe(Math.max(...counts));
		for (const item of schedule.days.flatMap((d) => d.items)) {
			expect(item.date <= '2026-10-06').toBe(true);
			expect(item.date >= TODAY).toBe(true);
		}
	});

	it('6. remaining < daysAvailable -> starts day 1, empty days elsewhere', () => {
		const schedule = buildSchedule(lessons(3), TODAY, '2026-10-10');
		expect(schedule.daysAvailable).toBe(10);
		// First lesson on day 1.
		expect(schedule.days[0].count).toBe(1);
		expect(schedule.days[0].items[0].lesson.id).toBe(1);
		const nonEmpty = schedule.days.filter((d) => d.count > 0);
		expect(nonEmpty).toHaveLength(3);
		expect(schedule.days.filter((d) => d.count === 0)).toHaveLength(7);
	});

	it('7. single lesson, single day -> on today', () => {
		const schedule = buildSchedule(lessons(1), TODAY, TODAY);
		expect(schedule.days).toHaveLength(1);
		expect(schedule.days[0].items[0].date).toBe(TODAY);
	});

	it('8. single lesson, far deadline -> scheduled early (day 1), not the deadline', () => {
		const schedule = buildSchedule(lessons(1), TODAY, '2026-10-11');
		expect(schedule.daysAvailable).toBe(11);
		expect(schedule.days[0].items).toHaveLength(1);
		expect(schedule.days[0].items[0].date).toBe(TODAY);
		expect(schedule.days[10].count).toBe(0);
	});

	it('9. preserves input order', () => {
		const input: ScheduleLesson[] = [
			{ id: 30, title: 'c', status: 'pending' },
			{ id: 10, title: 'a', status: 'in_progress' },
			{ id: 20, title: 'b', status: 'pending' }
		];
		const schedule = buildSchedule(input, TODAY, '2026-10-03');
		const ids = schedule.days.flatMap((d) => d.items.map((i) => i.lesson.id));
		expect(ids).toEqual([30, 10, 20]);
	});

	it('10. no scheduled date is before today or after deadline', () => {
		const schedule = buildSchedule(lessons(37), TODAY, '2026-10-20');
		for (const date of allDates(schedule)) {
			expect(date >= TODAY).toBe(true);
			expect(date <= '2026-10-20').toBe(true);
		}
	});

	it('11. completed lessons are excluded from scheduling', () => {
		const input: ScheduleLesson[] = [
			{ id: 1, title: 'a', status: 'completed' },
			{ id: 2, title: 'b', status: 'pending' },
			{ id: 3, title: 'c', status: 'in_progress' },
			{ id: 4, title: 'd', status: 'completed' }
		];
		const schedule = buildSchedule(input, TODAY, '2026-10-02');
		expect(schedule.remaining).toBe(2);
		expect(schedule.allComplete).toBe(false);
		const ids = schedule.days.flatMap((d) => d.items.map((i) => i.lesson.id));
		expect(ids).toEqual([2, 3]);
	});

	it('14. 100 lessons over 13 days -> sums correctly and is monotonic', () => {
		const schedule = buildSchedule(lessons(100), TODAY, '2026-10-13');
		expect(schedule.daysAvailable).toBe(13);
		const counts = schedule.days.map((d) => d.count);
		expect(counts.reduce((a, b) => a + b, 0)).toBe(100);
		for (const c of counts) {
			expect(c).toBeGreaterThanOrEqual(Math.floor(100 / 13));
			expect(c).toBeLessThanOrEqual(Math.ceil(100 / 13));
		}
		// Assignment is monotonic non-decreasing across days.
		const byItem = allDates(schedule);
		expect(byItem).toHaveLength(100);
		for (let i = 1; i < byItem.length; i++) {
			expect(byItem[i] >= byItem[i - 1]).toBe(true);
		}
		// Same-day grouping follows input order within each day.
		const ids = schedule.days.flatMap((d) => d.items.map((i) => i.lesson.id));
		expect(ids).toEqual(Array.from({ length: 100 }, (_, i) => i + 1));
	});
});

describe('distributeEvenly', () => {
	it('12. splits counts front-loaded and sums to n', () => {
		expect(distributeEvenly(10, 3)).toEqual([4, 3, 3]);
		expect(distributeEvenly(3, 10)).toEqual([1, 1, 1, 0, 0, 0, 0, 0, 0, 0]);
		expect(distributeEvenly(0, 5)).toEqual([0, 0, 0, 0, 0]);
		expect(distributeEvenly(7, 1)).toEqual([7]);
		expect(distributeEvenly(1, 1)).toEqual([1]);
	});

	it('12b. sum invariance across several values', () => {
		const cases: Array<[number, number]> = [
			[42, 6],
			[100, 13],
			[5, 30],
			[1, 1],
			[17, 4],
			[0, 3]
		];
		for (const [n, days] of cases) {
			const counts = distributeEvenly(n, days);
			expect(counts).toHaveLength(days);
			expect(counts.reduce((a, b) => a + b, 0)).toBe(n);
		}
	});

	it('handles zero or negative day counts', () => {
		expect(distributeEvenly(5, 0)).toEqual([]);
		expect(distributeEvenly(0, 0)).toEqual([]);
	});
});

describe('date helpers', () => {
	it('13a. isIsoDate validates strict YYYY-MM-DD and real calendar dates', () => {
		expect(isIsoDate('2026-02-28')).toBe(true);
		expect(isIsoDate('2024-02-29')).toBe(true);
		expect(isIsoDate('2026-13-01')).toBe(false);
		expect(isIsoDate('2026-02-30')).toBe(false);
		expect(isIsoDate('26-01-01')).toBe(false);
		expect(isIsoDate('2026-1-1')).toBe(false);
		expect(isIsoDate('2026-00-10')).toBe(false);
		expect(isIsoDate('')).toBe(false);
		expect(isIsoDate('not-a-date')).toBe(false);
	});

	it('13b. parseIsoDateUtc returns UTC midnight epoch and rejects invalid', () => {
		expect(parseIsoDateUtc('1970-01-01')).toBe(0);
		expect(parseIsoDateUtc('1970-01-02')).toBe(86400000);
		expect(() => parseIsoDateUtc('2026-02-30')).toThrow();
	});

	it('13c. addDays crosses month boundaries', () => {
		expect(addDays('2026-02-28', 1)).toBe('2026-03-01');
		expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
		expect(addDays('2026-01-01', -1)).toBe('2025-12-31');
	});

	it('13d. daysBetween is whole UTC days', () => {
		expect(daysBetween('2026-10-01', '2026-10-31')).toBe(30);
		expect(daysBetween('2026-10-31', '2026-10-01')).toBe(-30);
		expect(daysBetween('2026-10-01', '2026-10-01')).toBe(0);
	});

	it('13e. addDays across a DST boundary in a non-UTC system tz stays correct', () => {
		const original = process.env.TZ;
		process.env.TZ = 'America/New_York';
		try {
			// US DST spring-forward is 2026-03-08.
			expect(addDays('2026-03-07', 1)).toBe('2026-03-08');
			expect(addDays('2026-03-08', 1)).toBe('2026-03-09');
			// Fall-back is 2026-11-01.
			expect(addDays('2026-10-31', 1)).toBe('2026-11-01');
			expect(addDays('2026-11-01', 1)).toBe('2026-11-02');
			expect(daysBetween('2026-03-07', '2026-03-09')).toBe(2);
		} finally {
			if (original === undefined) delete process.env.TZ;
			else process.env.TZ = original;
		}
	});
});
