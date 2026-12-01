import type { Page } from '@playwright/test';
import {
	test,
	expect,
	open,
	openWeek,
	openAdd,
	searchFood,
	dialog,
	entryIn,
	shot,
	W,
	BASE,
	fillFood,
	createFoodPage,
	foodId,
	fact,
	postAction,
	startRecipe,
	saveRecipe,
	logFoodOn,
	deleteFoodAt
} from './support';
import { createFood, searchFoodsApi } from '../weekly-plan-leftovers/support';

const CAP = 'foods';
test.describe.configure({ mode: 'serial' });
test.use({ actionTimeout: 15_000, viewport: { width: 1280, height: 1000 } });

const sharedId = async (page: Page, name: string) => {
	const r = await searchFoodsApi(page, name);
	const f = r.foods.find((x) => x.name === name && !x.own);
	if (!f) throw new Error(`shared food ${name} not found`);
	return f.id;
};

const calories = (page: Page) =>
	page.locator('[data-nutrition="per-serving"] [data-nutrient="Calories"]');

test('Create and add (plan Food tab, per 100 g)', async ({ page }) => {
	await openWeek(page, W.create);
	await createFood(
		page,
		'Mon breakfast',
		'qa-mf Greek yogurt',
		{ kcal: '97', protein: '9', carbs: '4', fat: '5' },
		'170'
	);
	const entry = entryIn(page, 'Mon breakfast', /Greek yogurt/);
	await expect(entry).toContainText('170 g');
	await shot(page, CAP, 'create-and-add');
	const found = (await searchFoodsApi(page, 'greek')).foods.find(
		(f) => f.name === 'qa-mf Greek yogurt' && f.own
	);
	expect(found).toBeTruthy();
});

test('Entered per serving', async ({ page }) => {
	await createFoodPage(page, {
		name: 'qa-mf-bar',
		mode: 'serving',
		servingGrams: '60',
		servingName: '1 bar',
		kcal: '230',
		protein: '20',
		carbs: '25',
		fat: '8',
		extras: { 'Sodium (mg)': '300' }
	});
	await expect(fact(page, 'Calories')).toHaveText('230');
	await expect(fact(page, 'Sodium')).toContainText('300 mg');
	await expect(page.locator('[data-units]')).toContainText(/1 bar = 60 g/);
	await shot(page, CAP, 'entered-per-serving');
	// Per 100 g, observed by planning 100 g: 383.3 kcal.
	await openWeek(page, W.create);
	await openAdd(page, 'Tue lunch');
	await searchFood(page, 'qa-mf-bar');
	await dialog(page)
		.getByRole('radio', { name: /qa-mf-bar/ })
		.check();
	const units = await dialog(page).getByLabel('Unit').locator('option').allInnerTexts();
	expect(units).toEqual(['g', 'bar']);
	await dialog(page).getByLabel('Amount').fill('100');
	await dialog(page).getByRole('button', { name: 'Add food' }).click();
	await expect(dialog(page)).toHaveCount(0);
	await page.waitForLoadState('networkidle');
	const day = page.locator('[data-day-kcal]');
	await expect(day.first()).toBeVisible();
	await expect
		.poll(async () =>
			(await day.evaluateAll((els) => els.map((e) => e.getAttribute('data-day-kcal')))).map(Number)
		)
		.toContain(383);
});

test('Invalid numbers: negative protein', async ({ page }) => {
	await open(page, '/foods/new');
	await fillFood(page, page, { name: 'qa-mf-neg', kcal: '100', protein: '-5' });
	await page.getByRole('button', { name: 'Save food' }).click();
	const err = page.locator('#food-proteinG-error');
	await expect(err).toBeVisible();
	await expect(page).toHaveURL(/\/foods\/new/);
	await shot(page, CAP, 'invalid-numbers');
	expect(await foodId(page, 'qa-mf-neg')).toBeNull();
});

test('Part larger than its whole', async ({ page }) => {
	await open(page, '/foods/new');
	await fillFood(page, page, {
		name: 'qa-mf-part',
		mode: 'serving',
		servingGrams: '50',
		kcal: '200',
		protein: '5',
		carbs: '25',
		fat: '8',
		extras: { 'Saturated fat (g)': '10', 'Total sugars (g)': '30' }
	});
	await page.getByRole('button', { name: 'Save food' }).click();
	await expect(page.locator('#food-satFatG-error')).toContainText(/cannot be more than/i);
	await expect(page.locator('#food-sugarsG-error')).toContainText(/cannot be more than/i);
	await expect(page).toHaveURL(/\/foods\/new/);
	await shot(page, CAP, 'part-larger-than-whole');
	expect(await foodId(page, 'qa-mf-part')).toBeNull();
});

test('Unknown is not zero', async ({ page }) => {
	await createFoodPage(page, {
		name: 'qa-mf-nofiber',
		kcal: '120',
		protein: '4',
		carbs: '20',
		fat: '2',
		extras: { 'Sodium (mg)': '0' }
	});
	await expect(fact(page, 'Dietary fiber')).toHaveText('not given');
	// An entered 0 is a value, not "not given".
	await expect(fact(page, 'Sodium')).not.toContainText('not given');
	await shot(page, CAP, 'unknown-is-not-zero');
});

test('Food with an extra unit / custom food without units', async ({ page }) => {
	await createFoodPage(page, {
		name: 'qa-mf-each',
		kcal: '50',
		units: [{ name: 'each', grams: '120' }]
	});
	await createFoodPage(page, { name: 'qa-mf-plain', kcal: '60' });
	await openWeek(page, W.units);
	await openAdd(page, 'Mon lunch');
	await searchFood(page, 'qa-mf-each');
	await dialog(page)
		.getByRole('radio', { name: /qa-mf-each/ })
		.check();
	expect(await dialog(page).getByLabel('Unit').locator('option').allInnerTexts()).toEqual([
		'g',
		'each'
	]);
	await shot(page, CAP, 'food-with-an-extra-unit');
	await dialog(page).getByLabel('Search foods').fill('qa-mf-plain');
	await dialog(page)
		.getByRole('radio', { name: /qa-mf-plain/ })
		.check();
	expect(await dialog(page).getByLabel('Unit').locator('option').allInnerTexts()).toEqual(['g']);
	await shot(page, CAP, 'custom-food-without-units');
});

test('Own unit used in a recipe', async ({ page }) => {
	await createFoodPage(page, {
		name: 'qa-mf-powder',
		kcal: '400',
		protein: '80',
		carbs: '5',
		fat: '5',
		units: [{ name: 'scoop', grams: '32' }]
	});
	await startRecipe(page, 'qa-mf-r-scoop', 1, [
		{
			amount: '2',
			unit: 'scoop',
			name: 'qa-mf-powder',
			link: { query: 'qa-mf-powder', food: 'qa-mf-powder' }
		}
	]);
	// No weight prompt: the unit converts.
	await expect(page.getByLabel('About how many grams?')).toHaveCount(0);
	await saveRecipe(page, 'qa-mf-r-scoop');
	// 64 g at 400 kcal/100 g = 256 kcal.
	await expect(calories(page)).toHaveText('256');
	await expect(page.locator('li[data-counts="true"]')).toHaveCount(1);
	await shot(page, CAP, 'own-unit-used-in-a-recipe');
});

test('Duplicate unit', async ({ page }) => {
	const id = await foodId(page, 'qa-mf-bar');
	await open(page, `/foods/${id}/edit`);
	const names = page.locator('input[name="unitName"]');
	const n = await names.count();
	await names.nth(n - 1).fill('bar');
	await page
		.locator('input[name="unitGrams"]')
		.nth(n - 1)
		.fill('30');
	await page.getByRole('button', { name: 'Save changes' }).click();
	await expect(
		page
			.locator('.field-error')
			.filter({ hasText: /already|twice|duplicate|same/i })
			.first()
	).toBeVisible();
	await expect(page).toHaveURL(/\/edit/);
	await shot(page, CAP, 'duplicate-unit');
});

test('List own foods, no shared, no other users', async ({ page, other }) => {
	await createFoodPage(page, { name: 'qa-mf-list-a', kcal: '100' });
	await createFoodPage(page, {
		name: 'qa-mf-list-b',
		mode: 'serving',
		servingGrams: '40',
		servingName: '1 cup',
		kcal: '150'
	});
	await open(page, '/foods?q=qa-mf-list');
	const items = page.locator('ul.card li');
	await expect(items).toHaveCount(2);
	await expect(items.nth(0)).toContainText('qa-mf-list-a');
	await expect(items.nth(0)).toContainText('100 kcal per 100 g');
	await expect(items.nth(1)).toContainText('150 kcal per cup');
	await shot(page, CAP, 'list-own-foods');
	await open(page, '/foods');
	await expect(page.getByText('Broccoli, raw')).toHaveCount(0);
	await open(other, '/foods?q=qa-mf-list');
	await expect(other.locator('ul.card li')).toHaveCount(0);
});

test('Empty: a user with no foods', async ({ other }) => {
	await open(other, '/foods');
	const count = await other.locator('ul.card li').count();
	test.info().annotations.push({ type: 'other-user-foods', description: String(count) });
	if (count === 0) {
		await expect(other.getByTestId('foods-empty')).toBeVisible();
		await expect(other.getByRole('link', { name: 'Add your first food' })).toBeVisible();
		await shot(other, CAP, 'empty');
	} else {
		await open(other, '/foods?q=zzqx-nothing');
		await expect(other.getByText(/No foods of yours match/)).toBeVisible();
		await shot(other, CAP, 'empty-search');
	}
});

test('Shared food page is read-only; USDA extras', async ({ page }) => {
	const id = await sharedId(page, 'Broccoli, raw');
	await open(page, `/foods/${id}`);
	await expect(page.getByRole('heading', { level: 1, name: 'Broccoli, raw' })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Edit', exact: true })).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'Delete', exact: true })).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'Copy to my foods' })).toBeVisible();
	await expect(page.locator('[data-facts-panel]')).toBeVisible();
	await expect(page.locator('[data-units]')).toBeVisible();
	await shot(page, CAP, 'shared-food-page');
	for (const label of ['Dietary fiber', 'Sodium', 'Potassium', 'Calcium', 'Iron']) {
		await expect(fact(page, label), label).not.toHaveText('not given');
	}
	await expect(fact(page, 'Added sugars')).toHaveText('not given');
	await shot(page, CAP, 'usda-extras');
	const res = await page.goto(`/foods/${id}/edit`);
	expect(res?.status()).toBe(404);
});

test('Copy and adjust a shared food', async ({ page }) => {
	const id = await sharedId(page, 'Broccoli, raw');
	await open(page, `/foods/${id}`);
	const before = await fact(page, 'Calories').innerText();
	await page.getByRole('button', { name: 'Copy to my foods' }).click();
	await expect(page).toHaveURL(/\/foods\/[^/]+\/edit/);
	await page.locator('html[data-hydrated="true"]').waitFor();
	await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Broccoli, raw (copy)');
	const kcal = page.getByLabel('Calories (kcal)', { exact: true });
	const orig = Number(await kcal.inputValue());
	await kcal.fill(String(orig + 100));
	await page.getByRole('button', { name: 'Save changes' }).click();
	await expect(
		page.getByRole('heading', { level: 1, name: 'Broccoli, raw (copy)' })
	).toBeVisible();
	await expect(page.getByText('Your food')).toBeVisible();
	await expect(page.getByRole('link', { name: 'Edit', exact: true })).toBeVisible();
	await expect(fact(page, 'Dietary fiber')).not.toHaveText('not given');
	await shot(page, CAP, 'copy-and-adjust');
	await open(page, `/foods/${id}`);
	expect(await fact(page, 'Calories').innerText()).toBe(before);
	// Remove the copy again (it is not named qa-).
	const copyId = (await foodId(page, 'Broccoli, raw (copy)'))!;
	await deleteFoodAt(page, copyId);
});

test('Edit calories keeps the earlier log entry', async ({ page }) => {
	await createFoodPage(page, {
		name: 'qa-mf-granola',
		kcal: '450',
		protein: '10',
		carbs: '60',
		fat: '15'
	});
	await startRecipe(page, 'qa-mf-r-granola', 1, [
		{
			amount: '100',
			unit: 'g',
			name: 'qa-mf-granola',
			link: { query: 'qa-mf-granola', food: 'qa-mf-granola' }
		}
	]);
	const path = await saveRecipe(page, 'qa-mf-r-granola');
	await expect(calories(page)).toHaveText('450');
	await logFoodOn(page, W.edit, W.edit, 'qa-mf-granola', '100');
	await expect(page.locator('[data-log]').filter({ hasText: 'qa-mf-granola' })).toContainText(
		'450 kcal'
	);
	const id = (await foodId(page, 'qa-mf-granola'))!;
	await open(page, `/foods/${id}/edit`);
	await page.getByLabel('Calories (kcal)', { exact: true }).fill('420');
	await page.getByRole('button', { name: 'Save changes' }).click();
	await expect(fact(page, 'Calories')).toHaveText('420');
	await open(page, path);
	await expect(calories(page)).toHaveText('420');
	await shot(page, CAP, 'edit-calories-recipe');
	await open(page, `/nutrition?week=${W.edit}`);
	await expect(page.locator('[data-log]').filter({ hasText: 'qa-mf-granola' })).toContainText(
		'450 kcal'
	);
	await shot(page, CAP, 'edit-calories-log-unchanged');
});

test('Delete a used food (2 rows, 1 planned, 3 logs), cancel first', async ({ page }) => {
	test.setTimeout(120_000);
	await createFoodPage(page, {
		name: 'qa-mf-del',
		kcal: '200',
		protein: '10',
		carbs: '20',
		fat: '5',
		extras: { 'Sodium (mg)': '100' }
	});
	await startRecipe(page, 'qa-mf-r-del', 1, [
		{
			amount: '100',
			unit: 'g',
			name: 'qa-mf-del',
			link: { query: 'qa-mf-del', food: 'qa-mf-del' }
		},
		{ amount: '50', unit: 'g', name: 'qa-mf-del', link: { query: 'qa-mf-del', food: 'qa-mf-del' } }
	]);
	const recipePath = await saveRecipe(page, 'qa-mf-r-del');
	await expect(page.locator('li[data-counts="true"]')).toHaveCount(2);
	await openWeek(page, W.del);
	await openAdd(page, 'Mon dinner');
	await searchFood(page, 'qa-mf-del');
	await dialog(page)
		.getByRole('radio', { name: /qa-mf-del/ })
		.check();
	await dialog(page).getByLabel('Amount').fill('100');
	await dialog(page).getByRole('button', { name: 'Add food' }).click();
	await expect(dialog(page)).toHaveCount(0);
	await page.waitForLoadState('networkidle');
	for (const d of ['2032-03-15', '2032-03-16', '2032-03-17'])
		await logFoodOn(page, W.del, d, 'qa-mf-del', '100');
	const id = (await foodId(page, 'qa-mf-del'))!;
	await open(page, `/foods/${id}`);
	await page.getByRole('button', { name: 'Delete', exact: true }).click();
	const usage = page.locator('[data-usage]');
	await expect(usage).toContainText('2 recipe ingredients');
	await expect(usage).toContainText('1 planned entry');
	await expect(usage).toContainText('3 log entries');
	await shot(page, CAP, 'delete-confirmation-counts');
	await page.getByRole('button', { name: 'Cancel' }).click();
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await open(page, `/foods/${id}`);
	await expect(page.getByRole('heading', { level: 1, name: 'qa-mf-del' })).toBeVisible();
	expect(await foodId(page, 'qa-mf-del')).toBe(id);
	await shot(page, CAP, 'delete-cancel-nothing-changes');
	await page.getByRole('button', { name: 'Delete', exact: true }).click();
	await page.getByRole('button', { name: 'Delete food' }).click();
	await expect(page).toHaveURL(/\/foods$/);
	expect(await foodId(page, 'qa-mf-del')).toBeNull();
	await open(page, '/foods?q=qa-mf-del');
	await expect(page.getByText(/No foods of yours match/)).toBeVisible();
	await open(page, recipePath);
	await expect(page.locator('li[data-counts="true"]')).toHaveCount(0);
	await expect(page.getByText('qa-mf-del').first()).toBeVisible();
	await expect(page.locator('[data-nutrition="none"]')).toBeVisible();
	await shot(page, CAP, 'delete-recipe-rows-unlinked');
	await openWeek(page, W.del);
	await expect(page.getByTestId('plan-entry').filter({ hasText: 'qa-mf-del' })).toHaveCount(0);
	await open(page, `/nutrition?week=${W.del}`);
	const logs = page.locator('[data-log]').filter({ hasText: 'qa-mf-del' });
	await expect(logs).toHaveCount(3);
	for (const l of await logs.all()) await expect(l).toContainText('200 kcal');
	await shot(page, CAP, 'delete-log-entries-kept');
});

test('Another user cannot see, edit, delete or copy; shared cannot be changed', async ({
	page,
	other
}) => {
	const mine = (await foodId(page, 'qa-mf-bar'))!;
	const missing = '00000000-0000-4000-8000-000000000000';
	const a = await other.goto(`/foods/${mine}`);
	const bodyA = await other.locator('body').innerText();
	const b = await other.goto(`/foods/${missing}`);
	const bodyB = await other.locator('body').innerText();
	expect(a?.status()).toBe(404);
	expect(b?.status()).toBe(404);
	expect(bodyA).toBe(bodyB);
	expect(bodyA).not.toContain('qa-mf-bar');
	await shot(other, CAP, 'other-users-food-not-found');
	expect((await other.goto(`/foods/${mine}/edit`))?.status()).toBe(404);
	expect((await searchFoodsApi(other, 'qa-mf-bar')).foods).toHaveLength(0);
	for (const act of ['?/delete', '?/copy']) {
		const r = await postAction(other, `/foods/${mine}${act}`, {});
		expect(r.status, act).toBe(404);
	}
	const body = { name: 'hijack', mode: 'per100', kcal: '1', proteinG: '1', carbsG: '1', fatG: '1' };
	expect((await postAction(other, `/foods/${mine}/edit`, body)).status).toBe(404);
	const sid = await sharedId(page, 'Broccoli, raw');
	expect((await postAction(page, `/foods/${sid}?/delete`, {})).status).toBe(404);
	expect((await postAction(page, `/foods/${sid}/edit`, body)).status).toBe(404);
	await open(page, `/foods/${sid}`);
	await expect(page.getByRole('heading', { level: 1, name: 'Broccoli, raw' })).toBeVisible();
	await open(page, `/foods/${mine}`);
	await expect(page.getByRole('heading', { level: 1, name: 'qa-mf-bar' })).toBeVisible();
	const ctx = await page.context().browser()!.newContext({ baseURL: BASE });
	const anon = await ctx.newPage();
	await anon.goto('/foods');
	await expect(anon).toHaveURL(/\/signin/);
	await ctx.close();
});
