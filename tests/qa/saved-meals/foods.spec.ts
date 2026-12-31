// Capability foods: deleting a food that is used, including by saved meals.
import {
	addExistingFood,
	createFood,
	createLinkedRecipe,
	createMeal,
	entries,
	expect,
	formItems,
	logFood,
	logRows,
	mealCard,
	nm,
	open,
	openWeek,
	searchPlanFood,
	shot,
	slot,
	test,
	dialog,
	WEEKS
} from './support';

test.setTimeout(300_000);
const CAP = 'foods';

test('Delete a used food', async ({ page }) => {
	const food = nm('used-food');
	const foodId = await createFood(page, food, 100);
	const recipe = nm('used-recipe');
	const recipeId = await createLinkedRecipe(page, recipe, 2, [
		{ name: food, grams: 100 },
		{ name: food, grams: 50 }
	]);
	await openWeek(page, WEEKS.food);
	await addExistingFood(page, 'Mon lunch', food, '75');
	for (const amount of ['110', '120', '130'])
		await logFood(page, WEEKS.food, WEEKS.food, food, amount);
	await open(page, `/foods/${foodId}`);
	await page.getByRole('button', { name: 'Delete', exact: true }).click();
	const usage = page.locator('[data-usage]');
	await expect(usage).toContainText('2 recipe ingredients');
	await expect(usage).toContainText('1 planned entry');
	await expect(usage).toContainText('3 log entries');
	await shot(page, CAP, 'delete-a-used-food-confirm');
	await page.getByRole('button', { name: 'Delete food' }).click();
	await page.waitForURL(/\/foods$/);
	await open(page, `/recipes/${recipeId}/edit`);
	await expect(page.locator('li[data-row] [data-food="linked"]')).toHaveCount(0);
	await expect(page.locator('li[data-row="1"] input[name="ingredientAmount"]')).toHaveValue('100');
	await expect(page.locator('li[data-row="2"] input[name="ingredientAmount"]')).toHaveValue('50');
	await shot(page, CAP, 'delete-a-used-food-recipe');
	await openWeek(page, WEEKS.food);
	await expect(entries(page, 'Mon lunch')).toHaveCount(0);
	await open(page, `/nutrition?week=${WEEKS.food}`);
	await expect(logRows(page, food)).toHaveCount(3);
	for (const kcal of ['110 kcal', '120 kcal', '130 kcal'])
		await expect(logRows(page, food).filter({ hasText: kcal })).toHaveCount(1);
	await shot(page, CAP, 'delete-a-used-food', logRows(page, food).first());
	await openWeek(page, WEEKS.food);
	await searchPlanFood(page, 'Tue lunch', food);
	await expect(dialog(page).getByText(/No foods match/)).toBeVisible();
	await shot(page, CAP, 'delete-a-used-food-search');
});

test('Delete a food in a saved meal', async ({ page }) => {
	const gone = nm('inmeal-gone');
	const stays = nm('inmeal-stays');
	const goneId = await createFood(page, gone, 100);
	await createFood(page, stays, 100);
	const name = nm('inmeal-meal');
	const id = await createMeal(page, name, [
		{ food: gone, amount: '10', unit: 'g' },
		{ food: stays, amount: '20', unit: 'g' }
	]);
	await open(page, `/foods/${goneId}`);
	await page.getByRole('button', { name: 'Delete', exact: true }).click();
	await expect(page.locator('[data-usage]')).toContainText('1 saved meal');
	await shot(page, CAP, 'delete-a-food-in-a-saved-meal-confirm');
	await page.getByRole('button', { name: 'Delete food' }).click();
	await page.waitForURL(/\/foods$/);
	await open(page, `/meals/${id}`);
	expect(await formItems(page)).toEqual([stays]);
	await open(page, '/meals');
	await expect(mealCard(page, name)).toContainText(stays);
	await expect(mealCard(page, name)).not.toContainText(gone);
	await shot(page, CAP, 'delete-a-food-in-a-saved-meal', mealCard(page, name));
});

test('Cancel (delete food)', async ({ page }) => {
	const food = nm('keepfood');
	const id = await createFood(page, food, 100);
	const name = nm('keepfood-meal');
	const mealIdValue = await createMeal(page, name, [{ food, amount: '10', unit: 'g' }]);
	await openWeek(page, WEEKS.food);
	await addExistingFood(page, 'Wed lunch', food, '75');
	await open(page, `/foods/${id}`);
	await page.getByRole('button', { name: 'Delete', exact: true }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await shot(page, CAP, 'cancel');
	await open(page, `/foods/${id}`);
	await expect(page.getByRole('heading', { name: food })).toBeVisible();
	await open(page, `/meals/${mealIdValue}`);
	expect(await formItems(page)).toEqual([food]);
	await openWeek(page, WEEKS.food);
	await expect(slot(page, 'Wed lunch')).toContainText(food);
});
