// Removes everything this suite created (names start with qa-sm-) and verifies nothing is left.
// Run on its own after the suite: QA_CLEANUP=1 npx playwright test --project=qa .../zz-cleanup.spec.ts
import type { Page } from '@playwright/test';
import { addDays, expect, open, openWeek, post, PREFIX, test, WEEKS } from './support';

test.skip(!process.env.QA_CLEANUP, 'cleanup runs only with QA_CLEANUP=1');
test.setTimeout(900_000);

const allWeeks = [
	...new Set([...Object.values(WEEKS), ...Object.values(WEEKS).map((w) => addDays(w, -7))])
].sort();

/** Grocery items added by hand are stored per week and outlive the plan, so they go one by one. */
const cleanGrocery = async (page: Page) => {
	for (const week of allWeeks) {
		await open(page, `/grocery?week=${week}`);
		const items = page.getByTestId('grocery-item').filter({ hasText: PREFIX });
		for (let left = await items.count(); left > 0; left--) {
			await items
				.first()
				.getByRole('button', { name: /^More for / })
				.click();
			const menu = page.locator('[popover]:popover-open');
			await menu.getByRole('button', { name: 'Delete item' }).click();
			await expect(items).toHaveCount(left - 1);
		}
	}
};

const clean = async (page: Page) => {
	// Saved meals
	await open(page, '/meals');
	for (const id of await page
		.locator('a[data-meal]')
		.filter({ hasText: PREFIX })
		.evaluateAll((els) => els.map((e) => e.getAttribute('data-meal')!)))
		await post(page, `/meals/${id}?/delete`, []);
	// Log entries
	for (const week of allWeeks) {
		await open(page, `/nutrition?week=${week}`);
		for (const id of await page
			.locator('li[data-log]')
			.filter({ hasText: PREFIX })
			.evaluateAll((els) => els.map((e) => e.getAttribute('data-log')!)))
			await post(page, `/nutrition?week=${week}&/remove`, [['logId', id]]);
	}
	// Recipes (takes their planned meals and batches)
	await open(page, `/recipes?q=${PREFIX}`);
	const recipes = await page
		.locator('main a[href*="/recipes/"]')
		.filter({ hasText: PREFIX })
		.evaluateAll((els) => els.map((e) => e.getAttribute('href')!.split('/').pop()!));
	for (const id of recipes) {
		await open(page, `/recipes/${id}`);
		await page.getByRole('button', { name: 'Delete', exact: true }).click();
		await page.getByRole('button', { name: 'Delete recipe' }).click();
		await page.waitForURL(/\/recipes$/);
	}
	// Foods (takes their planned entries)
	await open(page, `/foods?q=${PREFIX}`);
	const foods = await page
		.locator('main li a[href*="/foods/"]')
		.filter({ hasText: PREFIX })
		.evaluateAll((els) => els.map((e) => e.getAttribute('href')!.split('/').pop()!));
	for (const id of foods) await post(page, `/foods/${id}?/delete`, []);
	await cleanGrocery(page);
};

const verify = async (page: Page, who: string) => {
	await open(page, '/meals');
	await expect(page.locator('a[data-meal]').filter({ hasText: PREFIX })).toHaveCount(0);
	const meals = await page.locator('a[data-meal]').count();
	await open(page, `/recipes?q=${PREFIX}`);
	await expect(page.locator('main a').filter({ hasText: PREFIX })).toHaveCount(0);
	await open(page, `/foods?q=${PREFIX}`);
	await expect(page.locator('main li a').filter({ hasText: PREFIX })).toHaveCount(0);
	await open(page, '/leftovers');
	await expect(page.locator('main').getByText(PREFIX)).toHaveCount(0);
	let planned = 0;
	let logs = 0;
	for (const week of allWeeks) {
		await openWeek(page, week);
		planned += await page.getByTestId('plan-entry').count();
		await open(page, `/nutrition?week=${week}`);
		logs += await page.locator('li[data-log]').count();
		await open(page, `/grocery?week=${week}`);
		await expect(page.getByTestId('grocery-item').filter({ hasText: PREFIX })).toHaveCount(0);
	}
	console.log(`NOTE ${who}: meals ${meals}, plan entries ${planned}, log entries ${logs} left`);
	expect(planned).toBe(0);
	expect(logs).toBe(0);
};

test('clean up and verify: user', async ({ page }) => {
	await clean(page);
	await verify(page, 'user');
});

test('clean up and verify: other', async ({ other }) => {
	await clean(other);
	await verify(other, 'other');
});

// Entries of shared foods (crowded.spec.ts) carry no prefix, so they are removed by week.
test('clean up shared-food entries left in the week grid week', async ({ page }) => {
	await openWeek(page, WEEKS.crGrid);
	const remove = page
		.getByRole('button', {
			name: /^Remove (Pomegranates|Strawberries|Cauliflower|Blueberries|Mushrooms), /
		})
		.filter({ visible: true });
	for (let left = await remove.count(); left > 0; left--) {
		await remove.first().click();
		await expect(remove).toHaveCount(left - 1);
	}
});
