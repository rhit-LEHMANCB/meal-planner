import type { Page } from '@playwright/test';
import {
	test,
	expect,
	open,
	shot,
	W,
	createFoodPage,
	foodId,
	logFoodOn,
	clearLogs,
	deleteFoodAt,
	mondayOf,
	todayUtc,
	stateFor
} from './support';

const CAP = 'nutrition';
test.describe.configure({ mode: 'serial' });
test.use({ actionTimeout: 15_000, viewport: { width: 1280, height: 1000 } });

const thisWeek = mondayOf(todayUtc());
const today = todayUtc();
const todayBox = (page: Page) => page.getByTestId('today-extras');
const avg = (page: Page) => page.getByTestId('weekly-average');
const row = (page: Page, label: string) =>
	todayBox(page)
		.locator('div')
		.filter({ has: page.locator('dt', { hasText: new RegExp(`^${label}$`) }) })
		.first();

test.beforeAll(async ({ browser }) => {
	test.setTimeout(120_000);
	const ctx = await browser.newContext({ storageState: await stateFor(browser, 'user') });
	const page = await ctx.newPage();
	await clearLogs(page, [thisWeek]);
	await ctx.close();
});

test('Sodium partly known; fiber all known (today)', async ({ page }) => {
	await createFoodPage(page, {
		name: 'qa-mf-sod500',
		kcal: '100',
		protein: '5',
		carbs: '10',
		fat: '2',
		extras: { 'Sodium (mg)': '500', 'Dietary fiber (g)': '3' }
	});
	await createFoodPage(page, {
		name: 'qa-mf-nosod',
		kcal: '100',
		protein: '5',
		carbs: '10',
		fat: '2',
		extras: { 'Dietary fiber (g)': '2' }
	});
	await logFoodOn(page, thisWeek, today, 'qa-mf-sod500', '100');
	await logFoodOn(page, thisWeek, today, 'qa-mf-nosod', '100');
	await open(page, `/nutrition?week=${thisWeek}`);
	await expect(todayBox(page)).toBeVisible();
	await expect(row(page, 'Sodium')).toContainText('500 mg');
	await expect(row(page, 'Sodium')).toContainText('partial');
	await expect(row(page, 'Dietary fiber')).toContainText('5 g');
	await expect(row(page, 'Dietary fiber')).not.toContainText('partial');
	await shot(page, CAP, 'sodium-partly-known-fiber-all-known');
	await clearLogs(page, [thisWeek]);
});

test('Todays extras: logged protein bar, no goal for them', async ({ page }) => {
	await createFoodPage(page, {
		name: 'qa-mf-pbar',
		mode: 'serving',
		servingGrams: '60',
		servingName: '1 bar',
		kcal: '230',
		protein: '20',
		carbs: '25',
		fat: '8',
		extras: { 'Sodium (mg)': '300', 'Saturated fat (g)': '2' }
	});
	await logFoodOn(page, thisWeek, today, 'qa-mf-pbar', '1', 'bar');
	await open(page, `/nutrition?week=${thisWeek}`);
	await expect(todayBox(page)).toContainText(/Sodium\s*300 mg/);
	await expect(todayBox(page)).toContainText(/Saturated fat\s*2 g/);
	await expect(todayBox(page).getByRole('progressbar')).toHaveCount(0);
	await expect(page.getByRole('heading', { name: 'Daily goals' })).toBeVisible();
	await expect(page.locator('section[aria-labelledby="goals-title"]')).not.toContainText(/sodium|saturated/i);
	await expect(page.locator('section[aria-labelledby="goals-title"] input[type="text"], section[aria-labelledby="goals-title"] input[inputmode]')).toHaveCount(4);
	await shot(page, CAP, 'todays-extras');
	await clearLogs(page, [thisWeek]);
});

test('Weekly average of extras (1,000 mg and 2,000 mg gives 1,500 mg)', async ({ page }) => {
	await createFoodPage(page, {
		name: 'qa-mf-sod1000',
		kcal: '100',
		protein: '5',
		carbs: '10',
		fat: '2',
		extras: { 'Sodium (mg)': '1000' }
	});
	await logFoodOn(page, W.avg, '2032-03-22', 'qa-mf-sod1000', '100');
	await logFoodOn(page, W.avg, '2032-03-23', 'qa-mf-sod1000', '200');
	await open(page, `/nutrition?week=${W.avg}`);
	await expect(avg(page)).toContainText(/Sodium\s*1,?500 mg/);
	await shot(page, CAP, 'weekly-average-of-extras');
});

test('Per-100 g conversion shows in totals (bar entered per serving, 100 g logged)', async ({
	page
}) => {
	await createFoodPage(page, {
		name: 'qa-mf-conv',
		mode: 'serving',
		servingGrams: '60',
		servingName: '1 bar',
		kcal: '230',
		protein: '20',
		carbs: '25',
		fat: '8',
		extras: { 'Sodium (mg)': '300' }
	});
	await logFoodOn(page, W.panel, '2032-04-12', 'qa-mf-conv', '100');
	await open(page, `/nutrition?week=${W.panel}`);
	const a = avg(page);
	await expect(a).toContainText(/Calories\s*383/);
	await expect(a).toContainText(/Protein\s*33(\.3)? g/);
	await expect(a).toContainText(/Sodium\s*500 mg/);
	await shot(page, CAP, 'per-100g-conversion-in-totals');
});

test('Food deleted after logging keeps calories and sodium', async ({ page }) => {
	await createFoodPage(page, {
		name: 'qa-mf-gone',
		mode: 'serving',
		servingGrams: '60',
		servingName: '1 bar',
		kcal: '230',
		protein: '20',
		carbs: '25',
		fat: '8',
		extras: { 'Sodium (mg)': '300' }
	});
	await logFoodOn(page, W.logkeep, '2032-03-29', 'qa-mf-gone', '1', 'bar');
	await open(page, `/nutrition?week=${W.logkeep}`);
	await expect(avg(page)).toContainText(/Sodium\s*300 mg/);
	const id = (await foodId(page, 'qa-mf-gone'))!;
	await deleteFoodAt(page, id);
	await open(page, `/nutrition?week=${W.logkeep}`);
	await expect(page.locator('[data-log]').filter({ hasText: 'qa-mf-gone' })).toContainText(
		'230 kcal'
	);
	await expect(avg(page)).toContainText(/Calories\s*230/);
	await expect(avg(page)).toContainText(/Sodium\s*300 mg/);
	await shot(page, CAP, 'food-deleted-after-logging');
});
