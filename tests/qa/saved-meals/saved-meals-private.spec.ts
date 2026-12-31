// Capability saved-meals: empty states, privacy and the 100-meal limit. Uses the second account,
// which no other spec file creates meals in, so these tests run in order in one worker.
import type { Page } from '@playwright/test';
import {
	BASE,
	createFood,
	createMeal,
	createRecipe,
	dialog,
	expect,
	FAKE_ID,
	mealCard,
	nm,
	open,
	openMealTab,
	openWeek,
	post,
	shot,
	test,
	WEEKS
} from './support';

test.describe.configure({ mode: 'default' });
test.setTimeout(420_000);
const CAP = 'saved-meals';

const meals = async (page: Page) => {
	await open(page, '/meals');
	return page.locator('a[data-meal]').count();
};

test('Empty', async ({ other }) => {
	expect(await meals(other)).toBe(0);
	await expect(other.getByTestId('meals-empty')).toBeVisible();
	await expect(other.getByText(/Save something you eat often/)).toBeVisible();
	await shot(other, CAP, 'empty');
	await other.getByRole('link', { name: 'Create your first meal' }).click();
	await expect(other).toHaveURL(/\/meals\/new$/);
});

test('No saved meals', async ({ other }) => {
	expect(await meals(other)).toBe(0);
	await openMealTab(other, WEEKS.privacy, 'Mon breakfast');
	await expect(dialog(other)).toContainText('No saved meals yet');
	await shot(other, CAP, 'no-saved-meals');
	await dialog(other).getByRole('link', { name: 'Create a meal' }).click();
	await expect(other).toHaveURL(/\/meals\/new$/);
});

const snapshot = async (page: Page, id: string) => {
	await open(page, `/meals/${id}`);
	const name = await page.locator('#meal-name').inputValue();
	const items = await page.getByRole('list', { name: 'Items in this meal' }).innerText();
	return `${name}\n${items}`;
};

test("Another user's meal address, and another user's meal on the plan or log", async ({
	page,
	other
}) => {
	const food = nm('priv-food');
	const foodId = await createFood(page, food, 100);
	const name = nm('priv-meal');
	const id = await createMeal(page, name, [{ food, amount: '50', unit: 'g' }]);
	const before = await snapshot(page, id);

	const mine = await other.goto(`${BASE}/meals/${id}`);
	const theirText = await other.locator('body').innerText();
	await shot(other, CAP, 'another-users-meal-address');
	const missing = await other.goto(`${BASE}/meals/${FAKE_ID}`);
	const missingText = await other.locator('body').innerText();
	expect(mine!.status()).toBe(404);
	expect(missing!.status()).toBe(404);
	expect(theirText).toBe(missingText);
	expect(theirText).not.toContain(name);

	// Direct requests: edit and delete by address.
	const edit: [string, string][] = [
		['name', 'qa-sm-hijacked'],
		['itemKind', 'food'],
		['itemRef', foodId],
		['itemAmount', '1'],
		['itemUnit', 'g']
	];
	for (const [action, fields] of [
		['save', edit],
		['delete', []]
	] as const) {
		const theirs = await post(other, `/meals/${id}?/${action}`, [...fields]);
		const gone = await post(other, `/meals/${FAKE_ID}?/${action}`, [...fields]);
		console.log(
			`NOTE ${action}: theirs ${theirs.status}, missing ${gone.status} ${theirs.body.slice(0, 200)}`
		);
		expect(theirs.status).toBe(gone.status);
		expect(theirs.body).toBe(gone.body);
		expect(theirs.body).not.toContain('"type":"success"');
		expect(theirs.body).not.toContain('"type":"redirect"');
	}
	expect(await snapshot(page, id)).toBe(before);

	// Add or log by id.
	const planned = await post(other, `/plan?week=${WEEKS.privacy}&/addMeal`, [
		['date', WEEKS.privacy],
		['slot', 'dinner'],
		['mealId', id]
	]);
	const logged = await post(other, `/nutrition?week=${WEEKS.privacy}&/log`, [
		['week', WEEKS.privacy],
		['kind', 'meal'],
		['mealId', id],
		['date', WEEKS.privacy],
		['slot', '']
	]);
	console.log(`NOTE plan ${planned.body.slice(0, 250)}\nNOTE log ${logged.body.slice(0, 250)}`);
	for (const r of [planned, logged]) {
		expect(r.body).toContain('"type":"failure"');
		expect(r.body).toMatch(/no longer|not available|not found/i);
		expect(r.body).not.toContain(name);
		expect(r.body).not.toContain(food);
	}
	await openWeek(other, WEEKS.privacy);
	await expect(other.getByTestId('plan-entry')).toHaveCount(0);
	await shot(other, CAP, 'another-users-meal-on-the-plan-or-log');
	await open(other, `/nutrition?week=${WEEKS.privacy}`);
	await expect(other.locator('li[data-log]')).toHaveCount(0);
});

test("Someone else's food or recipe", async ({ page, other }) => {
	const theirFood = nm('theirs-food');
	const theirFoodId = await createFood(other, theirFood, 100);
	const theirRecipe = nm('theirs-recipe');
	const theirRecipeId = await createRecipe(other, theirRecipe);
	const own = nm('mine-food');
	const ownId = await createFood(page, own, 100);
	for (const [kind, ref, unit] of [
		['food', theirFoodId, 'g'],
		['recipe', theirRecipeId, '']
	]) {
		const name = nm(`stolen-${kind}`);
		const r = await post(page, '/meals/new?/save', [
			['name', name],
			['itemKind', 'food'],
			['itemRef', ownId],
			['itemAmount', '1'],
			['itemUnit', 'g'],
			['itemKind', kind],
			['itemRef', ref],
			['itemAmount', '1'],
			['itemUnit', unit]
		]);
		console.log(`NOTE stolen ${kind}: ${r.status} ${r.body.slice(0, 400)}`);
		expect(r.body).toContain('"type":"failure"');
		expect(r.body).toMatch(/(not|no longer) available/i);
		expect(r.body).not.toContain(kind === 'food' ? theirFood : theirRecipe);
		await open(page, '/meals');
		await expect(mealCard(page, name)).toHaveCount(0);
	}
	await shot(page, CAP, 'someone-elses-food-or-recipe');
});

test('Signed-out visitor', async ({ browser }) => {
	const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
	const p = await context.newPage();
	for (const path of ['/meals', '/meals/new', `/meals/${FAKE_ID}`]) {
		await p.goto(`${BASE}${path}`);
		await expect(p).toHaveURL(/\/signin/);
	}
	await open(p, `${BASE}/meals`);
	await expect(p.getByRole('button', { name: 'Sign in' })).toBeVisible();
	await shot(p, CAP, 'signed-out-visitor');
	await context.close();
});

test('At the limit', async ({ other }) => {
	const food = nm('limit-food');
	const foodId = await createFood(other, food, 100);
	const existing = await meals(other);
	const save = (i: number) =>
		post(other, '/meals/new?/save', [
			['name', nm(`limit-${String(i).padStart(3, '0')}`)],
			['itemKind', 'food'],
			['itemRef', foodId],
			['itemAmount', '1'],
			['itemUnit', 'g']
		]);
	try {
		// Seeded by direct request up to 99, then the 100th and 101st through the form.
		for (let i = existing; i < 99; i += 5)
			await Promise.all(Array.from({ length: Math.min(5, 99 - i) }, (_, k) => save(i + k)));
		expect(await meals(other)).toBe(99);
		await createMeal(other, nm('limit-hundredth'), [{ food, amount: '1', unit: 'g' }]);
		expect(await meals(other)).toBe(100);
		const name = nm('limit-over');
		await open(other, '/meals/new');
		await other.locator('#meal-name').fill(name);
		await other.locator('#meal-food-search').fill(food);
		await other.getByRole('button', { name: 'Search', exact: true }).click();
		await other.getByRole('list', { name: 'Foods found' }).getByRole('button').first().click();
		await other.getByLabel(`Amount of ${food}`, { exact: true }).fill('1');
		await other.getByRole('button', { name: 'Save meal' }).click();
		await expect(other.getByRole('alert')).toContainText(/100/);
		await expect(other.getByRole('alert')).toContainText(/most/i);
		await shot(other, CAP, 'at-the-limit');
		expect(await meals(other)).toBe(100);
		await expect(mealCard(other, name)).toHaveCount(0);
		// A direct request to the create form is refused at the limit too.
		const r = await save(101);
		expect(r.body).toContain('"type":"failure"');
		expect(await meals(other)).toBe(100);
	} finally {
		await open(other, '/meals');
		const ids = await other
			.locator('a[data-meal]')
			.filter({ hasText: 'qa-sm-' })
			.evaluateAll((els) => els.map((e) => e.getAttribute('data-meal')!));
		for (let i = 0; i < ids.length; i += 5)
			await Promise.all(ids.slice(i, i + 5).map((id) => post(other, `/meals/${id}?/delete`, [])));
	}
});
