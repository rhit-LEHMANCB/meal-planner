// Capability recipes: deleting a recipe, including from saved meals.
import {
	addCook,
	addDays,
	addLeftover,
	batch,
	createFood,
	createMeal,
	createRecipe,
	expect,
	formItems,
	FAKE_ID,
	mealCard,
	nm,
	open,
	openWeek,
	shot,
	test,
	WEEKS
} from './support';

test.setTimeout(300_000);
const CAP = 'recipes';

const startDelete = async (page: Parameters<typeof createFood>[0], id: string) => {
	await open(page, `/recipes/${id}`);
	await page.getByRole('button', { name: 'Delete', exact: true }).click();
	return page.getByRole('dialog');
};

test('Confirm delete', async ({ page }) => {
	const title = nm('conf-recipe');
	const id = await createRecipe(page, title);
	const d = await startDelete(page, id);
	await d.getByRole('button', { name: 'Delete recipe' }).click();
	await page.waitForURL(/\/recipes$/);
	await expect(page.getByRole('link', { name: new RegExp(title) })).toHaveCount(0);
	await shot(page, CAP, 'confirm-delete');
	const res = await page.goto(`/recipes/${id}`);
	expect(res!.status()).toBe(404);
	expect(FAKE_ID).not.toBe(id);
});

test('Cancel delete', async ({ page }) => {
	const title = nm('cancel-recipe');
	const id = await createRecipe(page, title);
	const d = await startDelete(page, id);
	await d.getByRole('button', { name: 'Cancel' }).click();
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await open(page, `/recipes/${id}`);
	await expect(page.getByRole('heading', { name: title })).toBeVisible();
	await expect(page.getByText('rice').first()).toBeVisible();
	await shot(page, CAP, 'cancel-delete');
});

test('Delete a recipe that is on the plan', async ({ page }) => {
	const title = nm('onplan-recipe');
	const id = await createRecipe(page, title, 4);
	await openWeek(page, WEEKS.recipe);
	await addCook(page, 'Mon dinner', title, 4, 1);
	await addLeftover(page, 'Tue dinner', title, 1);
	await addLeftover(page, 'Wed dinner', title, 1);
	await expect(await batch(page, title)).toHaveCount(1);
	const d = await startDelete(page, id);
	await expect(d).toContainText('3 planned meals');
	await shot(page, CAP, 'delete-a-recipe-that-is-on-the-plan-confirm');
	await d.getByRole('button', { name: 'Delete recipe' }).click();
	await page.waitForURL(/\/recipes$/);
	await openWeek(page, WEEKS.recipe);
	await expect(page.getByTestId('plan-entry').filter({ hasText: title })).toHaveCount(0);
	await shot(page, CAP, 'delete-a-recipe-that-is-on-the-plan');
	await expect(await batch(page, title)).toHaveCount(0);
	expect(addDays(WEEKS.recipe, 1) > WEEKS.recipe).toBe(true);
});

test('Delete a recipe that is in a saved meal', async ({ page }) => {
	const title = nm('inmeal-pudding');
	const id = await createRecipe(page, title);
	const a = nm('inmeal-a');
	const b = nm('inmeal-b');
	await createFood(page, a, 100);
	await createFood(page, b, 100);
	const name = nm('inmeal-recipe-meal');
	const meal = await createMeal(page, name, [
		{ food: a, amount: '10', unit: 'g' },
		{ recipe: title, n: '1' },
		{ food: b, amount: '20', unit: 'g' }
	]);
	const d = await startDelete(page, id);
	await expect(d).toContainText('1 saved meal');
	await shot(page, CAP, 'delete-a-recipe-that-is-in-a-saved-meal-confirm');
	await d.getByRole('button', { name: 'Delete recipe' }).click();
	await page.waitForURL(/\/recipes$/);
	await open(page, `/meals/${meal}`);
	expect(await formItems(page)).toEqual([a, b]);
	await open(page, '/meals');
	await expect(mealCard(page, name)).not.toContainText(title);
	await shot(page, CAP, 'delete-a-recipe-that-is-in-a-saved-meal', mealCard(page, name));
});
