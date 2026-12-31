// Capability meal-plan: the Add dialog's four tabs.
import {
	createFood,
	createMeal,
	dialog,
	entries,
	expect,
	nm,
	openAdd,
	openWeek,
	shot,
	test,
	WEEKS
} from './support';

const CAP = 'meal-plan';

test('Open the dialog', async ({ page }) => {
	await openWeek(page, WEEKS.ux);
	await openAdd(page, 'Tue dinner');
	await expect(dialog(page).getByRole('heading', { name: 'Add to Tue dinner' })).toBeVisible();
	await expect(dialog(page).getByRole('tab')).toHaveText(['Recipe', 'Leftover', 'Food', 'Meal']);
	await dialog(page).getByRole('tab', { name: 'Meal' }).click();
	await expect(dialog(page).getByRole('tab', { name: 'Meal' })).toHaveAttribute(
		'aria-selected',
		'true'
	);
	await shot(page, CAP, 'open-the-dialog');
});

test('Cancel (Add dialog)', async ({ page }) => {
	const food = nm('dlg-food');
	await createFood(page, food, 100);
	const name = nm('dlg-meal');
	await createMeal(page, name, [{ food, amount: '10', unit: 'g' }]);
	await openWeek(page, WEEKS.ux);
	await openAdd(page, 'Thu dinner');
	await dialog(page).getByRole('tab', { name: 'Meal' }).click();
	await dialog(page).getByLabel('Search meals').fill(name);
	await dialog(page)
		.getByRole('radio', { name: new RegExp(name) })
		.check();
	await page.keyboard.press('Escape');
	await expect(dialog(page)).toHaveCount(0);
	await openWeek(page, WEEKS.ux);
	await expect(entries(page, 'Thu dinner')).toHaveCount(0);
	await shot(page, CAP, 'cancel');

	await openAdd(page, 'Thu dinner');
	await dialog(page).getByRole('tab', { name: 'Meal' }).click();
	await dialog(page)
		.getByRole('radio', { name: new RegExp(name) })
		.check();
	await dialog(page).getByRole('button', { name: 'Cancel' }).click();
	await expect(dialog(page)).toHaveCount(0);
	await openWeek(page, WEEKS.ux);
	await expect(entries(page, 'Thu dinner')).toHaveCount(0);
});
