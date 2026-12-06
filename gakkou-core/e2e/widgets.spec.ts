import { test, expect } from '@playwright/test';
import { readFixtureState } from './helpers';

test('home renders the widget grid with calendar.month, tasks.next, practice and apps', async ({
	page
}) => {
	await page.goto('/');

	await expect(page.getByTestId('widget-grid')).toBeVisible();

	// Widgets render in config order. Assert the grid *contains* every expected
	// widget (count + membership) rather than an exact nth-by-nth equality, so
	// adding a widget does not make this test brittle. The first widget is still
	// pinned because config order is part of the contract.
	const wrappers = page.locator('[data-testid="widget-grid"] > [data-widget-id]');
	await expect(wrappers).toHaveCount(4);
	await expect(wrappers.nth(0)).toHaveAttribute('data-widget-id', 'calendar.month');
	for (const id of ['calendar.month', 'tasks.next', 'practice', 'apps']) {
		await expect(page.locator(`[data-widget-id="${id}"]`)).toHaveCount(1);
	}

	// Built-in apps widget.
	const apps = page.locator('[data-widget-id="apps"]');
	await expect(apps).toHaveCount(1);
	await expect(apps.getByRole('heading', { name: 'Apps' })).toBeVisible();

	// Built-in practice widget.
	const practice = page.locator('[data-widget-id="practice"]');
	await expect(practice).toHaveCount(1);
	await expect(practice.getByTestId('practice-widget')).toBeVisible();
	await expect(practice.getByRole('heading', { name: 'Practice' })).toBeVisible();

	// App-contributed calendar widget, previously skipped because no manifest declared it.
	const calendar = page.locator('[data-widget-id="calendar.month"]');
	await expect(calendar).toHaveCount(1);
	await expect(calendar.getByTestId('calendar-month-widget')).toBeVisible();
});

test('calendar month widget navigates months and opens the dropdown', async ({ page }) => {
	await page.goto('/');

	const widget = page.locator('[data-widget-id="calendar.month"]');
	const label = widget.getByTestId('cal-month-label');

	await expect(label).toBeVisible();
	const initial = (await label.textContent())?.trim();

	// Prev / next arrows change the label to the neighbouring month. Retry the
	// click until the Svelte app has hydrated and the handler is attached.
	await expect(async () => {
		await widget.getByTestId('cal-next').click();
		await expect(label).not.toHaveText(initial ?? '', { timeout: 500 });
	}).toPass({ timeout: 10_000 });

	await widget.getByTestId('cal-prev').click();
	await expect(label).toHaveText(initial ?? '');

	// The label is a button that opens a month dropdown.
	await label.click();
	const dropdown = widget.getByTestId('cal-month-dropdown');
	await expect(dropdown).toBeVisible();
	await expect(dropdown.getByRole('button')).toHaveCount(12);

	// Selecting a month jumps the view and closes the dropdown.
	await dropdown.getByRole('button').first().click();
	await expect(dropdown).toBeHidden();
});

test('calendar widget defaults to the merged "All" view', async ({ page }) => {
	await page.goto('/');

	const widget = page.locator('[data-widget-id="calendar.month"]');
	const select = widget.getByTestId('cal-curriculum-select');

	// The focus selector always renders (there is at least one curriculum) and
	// "All" is the first, default-selected option.
	await expect(select).toBeVisible();
	await expect(select).toHaveValue('__all__');
	const firstOption = select.locator('option').first();
	await expect(firstOption).toHaveAttribute('value', '__all__');
	await expect(firstOption).toHaveText('All');

	// The merged calendar still shows scheduled items (comp4920-w1 is seeded to
	// today+5 and has incomplete lessons).
	await expect(widget.getByTestId('cal-item').first()).toBeVisible();

	// math-intro is seeded overdue, so the aggregate excludes it from the grid.
	await expect(
		widget.locator('[data-testid="cal-item"][data-curriculum-id="math-intro"]')
	).toHaveCount(0);

	// Selecting "All" explicitly keeps the merged view populated.
	await select.selectOption('__all__');
	await expect(widget.getByTestId('cal-item').first()).toBeVisible();
});

test('clicking a scheduled item opens the detail popup and reveals the start prompt', async ({
	page,
	context
}) => {
	await context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
	// A tall viewport keeps the clicked chip (and its popover) clear of the
	// bottom-of-viewport clamp, so the top-alignment is observable.
	await page.setViewportSize({ width: 1280, height: 1000 });
	await page.goto('/');

	const widget = page.locator('[data-widget-id="calendar.month"]');

	// Deterministically focus the curriculum with a future deadline so the
	// current month contains scheduled items.
	const select = widget.getByTestId('cal-curriculum-select');
	await expect(select).toBeVisible();

	// Retry the interaction until hydration has attached the handlers and the
	// popup opens.
	await expect(async () => {
		await select.selectOption('comp4920-w1');
		const item = widget.getByTestId('cal-item').first();
		await item.click({ timeout: 1000 });
		await expect(page.getByTestId('cal-popup')).toBeVisible({ timeout: 500 });
	}).toPass({ timeout: 10_000 });

	const popup = page.getByTestId('cal-popup');
	await expect(popup.getByTestId('cal-popup-title')).toBeVisible();

	// The clicked item is visibly selected while the popup is open.
	const item = widget.getByTestId('cal-item').first();
	const lessonId = await item.getAttribute('data-lesson-id');
	const selectedItem = widget.locator('[data-testid="cal-item"][data-selected="true"]');
	await expect(selectedItem).toHaveCount(1);
	expect(lessonId).not.toBeNull();
	await expect(selectedItem).toHaveAttribute('data-lesson-id', lessonId!);

	// The popover is a compact, left-anchored popover: it sits just to the left
	// of the clicked item (flipping to the right when there is no room on the
	// left), and vertically overlaps the item (it may shift up to stay in the
	// viewport, but is never placed below the item).
	const itemBox = await item.boundingBox();
	const popupBox = await popup.boundingBox();
	expect(itemBox).not.toBeNull();
	expect(popupBox).not.toBeNull();
	if (itemBox && popupBox) {
		const overlapsVertically =
			popupBox.y <= itemBox.y + itemBox.height &&
			popupBox.y + popupBox.height >= itemBox.y;
		expect(overlapsVertically).toBe(true);
		const leftAnchored = Math.abs(popupBox.x + popupBox.width - itemBox.x) < 40;
		const rightAnchored = Math.abs(popupBox.x - (itemBox.x + itemBox.width)) < 60;
		expect(leftAnchored || rightAnchored).toBe(true);
	}
	// No darkened modal backdrop — the popover style is Google-Calendar-like.
	await expect(page.getByTestId('cal-popup-backdrop')).toHaveCount(0);
	await expect(page.getByTestId('cal-popup-outside')).toHaveCount(1);

	// The prompt text is shown verbatim so it survives a blocked clipboard.
	const prompt = popup.getByTestId('cal-prompt-text');
	await expect(prompt).toBeVisible();
	const text = (await prompt.textContent())?.trim() ?? '';
	expect(text.length).toBeGreaterThan(0);
	// Exact frozen format: Teach me lesson <id>: "<title>" in "<curriculum>".
	expect(text).toMatch(/^Teach me lesson \d+: ".+" in ".+"\.$/);

	// The focused curriculum has lessons 1..N completed; the closest startable
	// lesson (and therefore the prompt target) is derived from the fixture, not
	// hardcoded, so it stays correct as lesson progress changes.
	const lessons = readFixtureState('comp4920-w1').lessons as {
		id: number;
		title: string;
		status: string;
	}[];
	const nearest = lessons.find((lesson) => lesson.status !== 'completed');
	expect(nearest, 'fixture must retain an incomplete lesson').toBeTruthy();
	expect(text).toBe(
		`Teach me lesson ${nearest!.id}: "${nearest!.title}" in "COMP4920 Week 1: Ethics in Computing (Concepts & Thinkers)".`
	);

	// The "Get started" button copies and shows a transient confirmation.
	await popup.getByTestId('cal-popup-get-started').click();
	await expect(popup.getByTestId('cal-copied')).toBeVisible();

	await page.keyboard.press('Escape');
	await expect(popup).toBeHidden();
});

test('todo widget renders next tasks and shows at most 5 initially', async ({ page }) => {
	await page.goto('/');

	const widget = page.locator('[data-widget-id="tasks.next"]');
	await expect(widget.getByTestId('todo-widget')).toBeVisible();
	await expect(widget.getByRole('heading', { name: 'Next tasks' })).toBeVisible();

	// The fixture has incomplete lessons/assignments across curricula, so the
	// widget is never empty here.
	await expect(widget.getByTestId('todo-empty')).toHaveCount(0);
	const cards = widget.getByTestId('todo-card');
	await expect(cards.first()).toBeVisible();

	// At most 5 cards are rendered even though more tasks exist.
	const shown = await cards.count();
	expect(shown).toBeGreaterThan(0);
	expect(shown).toBeLessThanOrEqual(5);
});

test('todo widget show-more reveals the next batch then collapses', async ({ page }) => {
	await page.goto('/');

	const widget = page.locator('[data-widget-id="tasks.next"]');
	const cards = widget.getByTestId('todo-card');
	const showMore = widget.getByTestId('todo-show-more');
	await expect(showMore).toBeVisible();

	const initial = await cards.count();
	expect(initial).toBe(5);

	const total = Number((await widget.getByTestId('todo-count').textContent())?.trim().split(' ')[0]);
	expect(total).toBeGreaterThan(5);

	// Reveal the next batch (retry until hydration attaches the handler).
	await expect(async () => {
		await showMore.click({ timeout: 1000 });
		await expect(cards).not.toHaveCount(initial, { timeout: 500 });
	}).toPass({ timeout: 10_000 });
	const expanded = await cards.count();
	expect(expanded).toBeGreaterThan(initial);
	expect(expanded).toBeLessThanOrEqual(10);

	// When every task is visible the button collapses back to 5.
	if (expanded >= total) {
		await expect(showMore).toHaveText(/Show less/);
		await showMore.click();
		await expect(cards).toHaveCount(5);
	}
});

test('clicking a todo card copies its start prompt', async ({ page, context }) => {
	await context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
	await page.goto('/');

	const widget = page.locator('[data-widget-id="tasks.next"]');
	const card = widget.getByTestId('todo-card').first();
	await expect(card).toBeVisible();
	await expect(card).toHaveAttribute('title', /.+/);

	// Retry until hydration attaches the click handler.
	await expect(async () => {
		await card.click({ timeout: 1000 });
		await expect(widget.getByTestId('todo-copied')).toBeVisible({ timeout: 500 });
	}).toPass({ timeout: 10_000 });

	await expect(widget.getByTestId('todo-copied')).toHaveText('Copied!');
});
