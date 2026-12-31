// Capability saved-meals: create, list, calories, edit, delete, save a plan slot.
import {
	addCook,
	addExistingFood,
	addItem,
	addLeftover,
	addMealTo,
	createFood,
	createLinkedRecipe,
	createMeal,
	createRecipe,
	dialog,
	entries,
	expect,
	formItems,
	mealCard,
	mealId,
	nm,
	open,
	openWeek,
	post,
	saveMealForm,
	shot,
	slot,
	test,
	WEEKS
} from './support';

test.setTimeout(240_000);
const CAP = 'saved-meals';

/** Egg (50 g each, 140 kcal/100 g) and Bread (40 g slice, 200 kcal/100 g): 2 eggs + 1 slice = 220. */
const eggBread = async (page: Parameters<typeof createFood>[0], tag: string) => {
	const egg = nm(`${tag}-Egg`);
	const bread = nm(`${tag}-Bread`);
	await createFood(page, egg, 140, [['each', 50]]);
	await createFood(page, bread, 200, [['slice', 40]]);
	return {
		egg,
		bread,
		items: [
			{ food: egg, amount: '2', unit: 'each' },
			{ food: bread, amount: '1', unit: 'slice' }
		]
	};
};

test('Create a meal of foods', async ({ page }) => {
	const f = await eggBread(page, 'create');
	const name = nm('create-Usual breakfast');
	await createMeal(page, name, f.items);
	const card = mealCard(page, name);
	await expect(card).toContainText(new RegExp(`2 each ${f.egg}|${f.egg}.*2 each`));
	const text = await card.innerText();
	expect(text.indexOf(f.egg)).toBeGreaterThan(-1);
	expect(text.indexOf(f.bread)).toBeGreaterThan(text.indexOf(f.egg));
	await shot(page, CAP, 'create-a-meal-of-foods', card);
});

test('Meal with a recipe', async ({ page }) => {
	const granola = nm('rec-Granola');
	await createRecipe(page, granola);
	const name = nm('rec-meal');
	await createMeal(page, name, [{ recipe: granola, n: '1' }]);
	await expect(mealCard(page, name)).toContainText(granola);
	await expect(mealCard(page, name)).toContainText(/1 serving(?!s)/);
	await shot(page, CAP, 'meal-with-a-recipe', mealCard(page, name));
});

test('No name', async ({ page }) => {
	const f = await eggBread(page, 'noname');
	await open(page, '/meals/new');
	for (const item of f.items) await addItem(page, item);
	await saveMealForm(page);
	await expect(page.locator('#meal-name-error')).toBeVisible();
	await expect(page).toHaveURL(/\/meals\/new/);
	expect(await formItems(page)).toEqual([f.egg, f.bread]);
	await expect(page.getByLabel(`Amount of ${f.egg}`, { exact: true })).toHaveValue('2');
	await shot(page, CAP, 'no-name');
	await open(page, '/meals');
	await expect(page.locator('a[data-meal]').filter({ hasText: f.egg })).toHaveCount(0);
});

test('No items', async ({ page }) => {
	const name = nm('noitems');
	await open(page, '/meals/new');
	await page.locator('#meal-name').fill(name);
	await saveMealForm(page);
	await expect(page.getByText(/at least one item/i)).toBeVisible();
	await expect(page.locator('#meal-name')).toHaveValue(name);
	await shot(page, CAP, 'no-items');
	await open(page, '/meals');
	await expect(mealCard(page, name)).toHaveCount(0);
});

test('Invalid amount', async ({ page }) => {
	const f = await eggBread(page, 'zero');
	const name = nm('zero-meal');
	await open(page, '/meals/new');
	await page.locator('#meal-name').fill(name);
	await addItem(page, f.items[0]);
	await addItem(page, { food: f.bread, amount: '0', unit: 'slice' });
	await saveMealForm(page);
	const bad = page.getByLabel(`Amount of ${f.bread}`, { exact: true });
	await expect(bad).toHaveAttribute('aria-invalid', 'true');
	await expect(page.getByLabel(`Amount of ${f.egg}`, { exact: true })).not.toHaveAttribute(
		'aria-invalid',
		'true'
	);
	await expect(bad).toHaveValue('0');
	await expect(page.locator('#meal-name')).toHaveValue(name);
	await shot(page, CAP, 'invalid-amount');
	await open(page, '/meals');
	await expect(mealCard(page, name)).toHaveCount(0);
});

test('Invalid recipe servings are refused (0, 100, 1.5)', async ({ page }) => {
	const title = nm('serv-recipe');
	await createRecipe(page, title);
	const name = nm('serv-meal');
	await open(page, '/meals/new');
	await page.locator('#meal-name').fill(name);
	await addItem(page, { recipe: title, n: '0' });
	for (const bad of ['0', '100', '1.5']) {
		const field = page.getByLabel(`Servings of ${title}`, { exact: true });
		await field.fill(bad);
		const answered = page.waitForResponse((r) => r.request().method() === 'POST');
		await saveMealForm(page);
		expect(await (await answered).text()).toContain('"type":"failure"');
		await expect(page.getByRole('button', { name: 'Save meal' })).toBeEnabled();
		await expect(field).toHaveAttribute('aria-invalid', 'true');
	}
	await shot(page, CAP, 'extra-invalid-servings');
	await open(page, '/meals');
	await expect(mealCard(page, name)).toHaveCount(0);
});

test('Name over 120 characters and a 31st item are refused (direct request)', async ({ page }) => {
	const food = nm('limits-food');
	const foodId = await createFood(page, food, 100);
	const send = (name: string, items: number) =>
		post(page, '/meals/new?/save', [
			['name', name],
			...Array.from({ length: items }, (): [string, string][] => [
				['itemKind', 'food'],
				['itemRef', foodId],
				['itemAmount', '1'],
				['itemUnit', 'g']
			]).flat()
		]);
	const long = nm('limits-').padEnd(121, 'x');
	expect((await send(long, 1)).body).toContain('"type":"failure"');
	expect((await send(nm('limits-31'), 31)).body).toContain('"type":"failure"');
	await open(page, '/meals');
	await expect(page.locator('a[data-meal]').filter({ hasText: nm('limits-') })).toHaveCount(0);
	// The edges are accepted.
	await send(long.slice(0, 120), 30);
	await open(page, '/meals');
	await expect(mealCard(page, long.slice(0, 120))).toContainText('30 kcal');
});

test('List', async ({ page }) => {
	const f = await eggBread(page, 'list');
	const b = nm('list-B second');
	const a = nm('list-A first');
	await createMeal(page, b, [f.items[1]]);
	await createMeal(page, a, [f.items[0]]);
	await open(page, '/plan');
	await page.getByRole('link', { name: 'My meals' }).click();
	await expect(page).toHaveURL(/\/meals$/);
	await expect(mealCard(page, a)).toContainText(f.egg);
	await expect(mealCard(page, a)).toContainText('140 kcal');
	await expect(mealCard(page, b)).toContainText(f.bread);
	await expect(mealCard(page, b)).toContainText('80 kcal');
	const names = await page.locator('a[data-meal] span.font-bold').allInnerTexts();
	expect(names.indexOf(a)).toBeLessThan(names.indexOf(b));
	await shot(page, CAP, 'list', mealCard(page, a));
});

test('Total', async ({ page }) => {
	const f = await eggBread(page, 'total');
	const name = nm('total-meal');
	const id = await createMeal(page, name, f.items);
	await expect(mealCard(page, name)).toContainText('220 kcal');
	await expect(mealCard(page, name)).not.toContainText('partial');
	await shot(page, CAP, 'total', mealCard(page, name));
	await open(page, `/meals/${id}`);
	await expect(page.locator('header').filter({ hasText: name })).toContainText('220 kcal');
});

test('Food edited later', async ({ page }) => {
	const food = nm('later-food');
	const foodId = await createFood(page, food, 100);
	const recipeFood = nm('later-ing');
	const ingId = await createFood(page, recipeFood, 100);
	const recipe = nm('later-recipe');
	await createLinkedRecipe(page, recipe, 2, [{ name: recipeFood, grams: 200 }]);
	const name = nm('later-meal');
	await createMeal(page, name, [
		{ food, amount: '100', unit: 'g' },
		{ recipe, n: '1' }
	]);
	await expect(mealCard(page, name)).toContainText('200 kcal');
	for (const [id, kcal] of [
		[foodId, '300'],
		[ingId, '150']
	]) {
		await open(page, `/foods/${id}/edit`);
		await page.getByRole('radio', { name: 'Per 100 g' }).check();
		await page.getByLabel('Calories (kcal)', { exact: true }).fill(kcal);
		await page.getByRole('button', { name: /^Save/ }).click();
		await page.waitForURL(new RegExp(`/foods/${id}$`));
	}
	await open(page, '/meals');
	await expect(mealCard(page, name)).toContainText('450 kcal');
	await shot(page, CAP, 'food-edited-later', mealCard(page, name));
});

test('Partial', async ({ page }) => {
	const recipe = nm('partial-recipe');
	await createRecipe(page, recipe);
	const food = nm('partial-food');
	await createFood(page, food, 100);
	const name = nm('partial-meal');
	await createMeal(page, name, [
		{ food, amount: '100', unit: 'g' },
		{ recipe, n: '1' }
	]);
	await expect(mealCard(page, name)).toContainText(/100 kcal.*partial/);
	await shot(page, CAP, 'partial', mealCard(page, name));
});

test('Change an item', async ({ page }) => {
	const f = await eggBread(page, 'change');
	const name = nm('change-meal');
	const id = await createMeal(page, name, f.items);
	await addMealTo(page, WEEKS.edit, 'Tue breakfast', name);
	await expect(slot(page, 'Tue breakfast')).toContainText('2 each');
	await open(page, `/meals/${id}`);
	await page.getByLabel(`Amount of ${f.egg}`, { exact: true }).fill('3');
	const renamed = nm('change-renamed');
	await page.locator('#meal-name').fill(renamed);
	await saveMealForm(page);
	await page.waitForLoadState('networkidle');
	await open(page, '/meals');
	await expect(mealCard(page, renamed)).toContainText('3 each');
	await expect(mealCard(page, name)).toHaveCount(0);
	await openWeek(page, WEEKS.edit);
	const tue = slot(page, 'Tue breakfast');
	await expect(tue).toContainText('2 each');
	await expect(tue).not.toContainText('3 each');
	await shot(page, CAP, 'change-an-item', tue);
});

test('Reorder', async ({ page }) => {
	const f = await eggBread(page, 'order');
	const name = nm('order-meal');
	const id = await createMeal(page, name, f.items);
	await open(page, `/meals/${id}`);
	await page.getByRole('button', { name: `Move ${f.bread} up` }).click();
	await saveMealForm(page);
	await page.waitForLoadState('networkidle');
	await open(page, `/meals/${id}`);
	expect(await formItems(page)).toEqual([f.bread, f.egg]);
	await open(page, '/meals');
	const text = await mealCard(page, name).innerText();
	expect(text.indexOf(f.bread)).toBeLessThan(text.indexOf(f.egg));
	await shot(page, CAP, 'reorder-list', mealCard(page, name));
	await addMealTo(page, WEEKS.edit, 'Wed breakfast', name);
	await expect(entries(page, 'Wed breakfast')).toHaveCount(2);
	await expect(entries(page, 'Wed breakfast').nth(0)).toContainText(f.bread);
	await expect(entries(page, 'Wed breakfast').nth(1)).toContainText(f.egg);
	await shot(page, CAP, 'reorder', slot(page, 'Wed breakfast'));
});

test('Delete', async ({ page }) => {
	const f = await eggBread(page, 'del');
	const name = nm('del-meal');
	const id = await createMeal(page, name, f.items);
	await addMealTo(page, WEEKS.edit, 'Thu breakfast', name);
	await open(page, `/meals/${id}`);
	await page.getByRole('button', { name: 'Delete', exact: true }).click();
	await page.getByRole('button', { name: 'Delete meal' }).click();
	await page.waitForURL(/\/meals$/);
	await expect(mealCard(page, name)).toHaveCount(0);
	await shot(page, CAP, 'delete');
	await openWeek(page, WEEKS.edit);
	await expect(entries(page, 'Thu breakfast')).toHaveCount(2);
	await shot(page, CAP, 'delete-plan-unchanged', slot(page, 'Thu breakfast'));
});

test('Cancel (delete meal)', async ({ page }) => {
	const f = await eggBread(page, 'keep');
	const name = nm('keep-meal');
	const id = await createMeal(page, name, f.items);
	await open(page, `/meals/${id}`);
	await page.getByRole('button', { name: 'Delete', exact: true }).click();
	await expect(page.getByRole('dialog')).toContainText('Delete this meal?');
	await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await shot(page, CAP, 'cancel');
	await open(page, `/meals/${id}`);
	expect(await formItems(page)).toEqual([f.egg, f.bread]);
});

const saveSlot = async (
	page: Parameters<typeof createFood>[0],
	week: string,
	where: string,
	name: string
) => {
	await openWeek(page, week);
	await page.getByRole('button', { name: `Save ${where} as a meal` }).click();
	await dialog(page).getByLabel('Name', { exact: true }).fill(name);
	await dialog(page).getByRole('button', { name: 'Save meal' }).click();
	await expect(dialog(page)).toHaveCount(0);
	await expect(page.getByRole('status').filter({ hasText: name })).toBeVisible();
};

test('Save a breakfast', async ({ page }) => {
	const f = await eggBread(page, 'slot');
	const name = nm('slot-Usual breakfast');
	await openWeek(page, WEEKS.save1);
	await addExistingFood(page, 'Tue breakfast', f.egg, '2', 'each');
	await addExistingFood(page, 'Tue breakfast', f.bread, '1', 'slice');
	await expect(entries(page, 'Tue breakfast')).toHaveCount(2);
	const before = await entries(page, 'Tue breakfast').allInnerTexts();
	await saveSlot(page, WEEKS.save1, 'Tue breakfast', name);
	await expect(entries(page, 'Tue breakfast')).toHaveCount(2);
	await shot(page, CAP, 'save-a-breakfast', slot(page, 'Tue breakfast'));
	await openWeek(page, WEEKS.save1);
	expect(await entries(page, 'Tue breakfast').allInnerTexts()).toEqual(before);
	const id = await mealId(page, name);
	await open(page, `/meals/${id}`);
	expect(await formItems(page)).toEqual([f.egg, f.bread]);
	await expect(page.getByLabel(`Amount of ${f.egg}`, { exact: true })).toHaveValue('2');
	await expect(page.getByLabel(`Unit of ${f.egg}`, { exact: true })).toHaveValue('each');
	await expect(page.getByLabel(`Amount of ${f.bread}`, { exact: true })).toHaveValue('1');
	await expect(page.getByLabel(`Unit of ${f.bread}`, { exact: true })).toHaveValue('slice');
});

test('Slot with a cook and Slot with a leftover', async ({ page }) => {
	const chili = nm('slot-chili');
	await createRecipe(page, chili, 6);
	await openWeek(page, WEEKS.save2);
	await addCook(page, 'Mon dinner', chili, 6, 2);
	await addLeftover(page, 'Tue dinner', chili, 1);
	const cookName = nm('slot-cook-meal');
	await saveSlot(page, WEEKS.save2, 'Mon dinner', cookName);
	let id = await mealId(page, cookName);
	await open(page, `/meals/${id}`);
	await expect(page.getByLabel(`Servings of ${chili}`, { exact: true })).toHaveValue('2');
	await shot(page, CAP, 'slot-with-a-cook');
	const leftName = nm('slot-left-meal');
	await saveSlot(page, WEEKS.save2, 'Tue dinner', leftName);
	id = await mealId(page, leftName);
	await open(page, `/meals/${id}`);
	await expect(page.getByLabel(`Servings of ${chili}`, { exact: true })).toHaveValue('1');
	await shot(page, CAP, 'slot-with-a-leftover');
});

test('Empty slot', async ({ page }) => {
	const food = nm('emptyslot-food');
	await createFood(page, food, 100);
	await openWeek(page, WEEKS.save1);
	await addExistingFood(page, 'Fri lunch', food, '50');
	await expect(page.getByRole('button', { name: 'Save Fri lunch as a meal' })).toBeVisible();
	await expect(slot(page, 'Fri dinner').getByTestId('plan-entry')).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'Save Fri dinner as a meal' })).toHaveCount(0);
	await shot(page, CAP, 'empty-slot', slot(page, 'Fri dinner'));
});
