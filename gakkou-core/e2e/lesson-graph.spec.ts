import { test, expect } from '@playwright/test';

test('lesson-graph app appears in launcher and nav', async ({ page }) => {
	await page.goto('/');

	await expect(page.getByRole('heading', { name: 'Apps' })).toBeVisible();

	const card = page.locator('main a[href="/app/lesson-graph"]');
	await expect(card).toHaveCount(1);
	await expect(card).toContainText('Lesson Graph');

	const nav = page.locator('nav');
	await expect(nav.locator('a[href="/app/lesson-graph"]')).toHaveCount(1);
});

test('lesson-graph lists curricula', async ({ page }) => {
	await page.goto('/app/lesson-graph');

	await expect(page.getByRole('heading', { name: 'Lesson Graph' })).toBeVisible();

	await expect(page.locator('a[href="/app/lesson-graph/math1231-algebra"]')).toHaveCount(1);
	await expect(
		page.locator('a[href="/app/lesson-graph/math1231-algebra"]')
	).toContainText('MATH1231 Algebra');
});

test('lesson-graph renders an interactive graph with lesson and milestone nodes', async ({
	page
}) => {
	await page.goto('/app/lesson-graph/math1231-algebra');

	await expect(page.getByRole('heading', { name: 'MATH1231 Algebra' })).toBeVisible();

	// svelte-flow renders into a `.svelte-flow` container.
	const flow = page.locator('.svelte-flow');
	await expect(flow).toHaveCount(1);

	// Lesson nodes are custom components with a `data-testid="lesson-node"`.
	const lessonNodes = flow.locator('[data-testid="lesson-node"]');
	await expect(lessonNodes.first()).toBeVisible();
	// 36 unit lessons + 6 milestones = 42 lessons total.
	await expect(lessonNodes).toHaveCount(36);

	// Milestone nodes carry a distinct badge.
	const milestoneNodes = flow.locator('[data-testid="milestone-node"]');
	await expect(milestoneNodes).toHaveCount(6);
	await expect(milestoneNodes.first()).toContainText('Milestone');
});

test('lesson-graph nodes are actually positioned and visible (regression)', async ({ page }) => {
	await page.goto('/app/lesson-graph/math1231-algebra');

	// The xyflow stylesheet MUST be imported, otherwise `.svelte-flow__node` has no
	// `position: absolute` and every node collapses into normal document flow
	// off-screen (present in the DOM but invisible).
	const firstFlowNode = page.locator('.svelte-flow__node').first();
	await expect(firstFlowNode).toBeVisible();

	const flowBox = await page.locator('.svelte-flow').boundingBox();
	expect(flowBox).not.toBeNull();

	// Every rendered node must be positioned inside/near the flow viewport, not
	// pushed thousands of pixels down the page by missing CSS.
	const positions = await page.locator('.svelte-flow__node').evaluateAll((nodes) =>
		nodes.map((n) => {
			const r = n.getBoundingClientRect();
			return { top: r.top, left: r.left, width: r.width, height: r.height };
		})
	);
	expect(positions.length).toBeGreaterThan(0);
	for (const p of positions) {
		expect(p.width).toBeGreaterThan(0);
		expect(p.height).toBeGreaterThan(0);
		// Within a sane band around the 70vh viewport (page height is well under 4000px).
		expect(p.top).toBeLessThan(4000);
		expect(p.left).toBeLessThan(4000);
	}

	// The node wrapper must actually be absolutely positioned by the xyflow CSS.
	const nodePosition = await firstFlowNode.evaluate((n) => getComputedStyle(n).position);
	expect(nodePosition).toBe('absolute');
});

test('lesson-graph 404s on a missing curriculum', async ({ page }) => {
	const response = await page.goto('/app/lesson-graph/does-not-exist');
	expect(response?.status()).toBe(404);
});
