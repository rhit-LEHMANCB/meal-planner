// Phone width, keyboard use and a short regression pass.
import { credentials, signIn, signOut } from '../helpers';
import {
	addCook,
	addDays,
	addLeftover,
	createFood,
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
	openAdd,
	openWeek,
	shot,
	slot,
	test,
	WEEKS
} from './support';
import type { Page } from '@playwright/test';

test.setTimeout(300_000);

const noOverflow = async (page: Page) =>
	expect(
		await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
		`horizontal overflow on ${new URL(page.url()).pathname}`
	).toBeLessThanOrEqual(0);

/**
 * The plan's fridge list shows batches from every week, including the long unbroken names that
 * long-names.spec.ts cooks alongside (and records there as an observation), so it is left out.
 */
const noPlanOverflow = async (page: Page) => {
	// By id, not role: with the Add dialog open the page behind it has no accessible roles.
	await page
		.locator('#fridge-title')
		.evaluate((e) => (e.closest('section')!.style.display = 'none'));
	await noOverflow(page);
};

const focused = (page: Page) =>
	page.evaluate(() => {
		const e = document.activeElement as HTMLElement | null;
		if (!e) return '';
		const label =
			e.getAttribute('aria-label') ||
			(e as HTMLInputElement).labels?.[0]?.innerText ||
			e.innerText ||
			'';
		return `${e.tagName} ${label}`.replace(/\s+/g, ' ').trim();
	});

const tabTo = async (page: Page, pattern: RegExp, max = 60) => {
	for (let i = 0; i < max; i++) {
		if (pattern.test(await focused(page))) return;
		await page.keyboard.press('Tab');
	}
	throw new Error(`Never reached ${pattern} by Tab`);
};

test('phone width: new screens', async ({ page }) => {
	const long = nm('phone-Extra creamy wholegrain oat porridge with a very long food name');
	const egg = nm('phone-Egg');
	await createFood(page, long, 100);
	await createFood(page, egg, 100, [['each', 50]]);
	const name = nm('phone-A meal with a rather long name that has to wrap on a phone screen');
	await page.setViewportSize({ width: 375, height: 812 });
	const id = await createMeal(page, name, [
		{ food: egg, amount: '2', unit: 'each' },
		{ food: long, amount: '100', unit: 'g' }
	]);
	await open(page, '/meals');
	await noOverflow(page);
	await shot(page, 'ux', 'phone-my-meals', mealCard(page, name));
	await page.getByRole('button', { name: 'Menu' }).click();
	await expect(page.locator('#main-menu').getByRole('link', { name: 'My meals' })).toBeVisible();
	await shot(page, 'ux', 'phone-menu');
	await open(page, `/meals/${id}`);
	await noOverflow(page);
	await shot(page, 'ux', 'phone-meal-edit');
	await shot(page, 'ux', 'phone-meal-edit-items', page.getByRole('button', { name: 'Save meal' }));
	await page.getByRole('button', { name: 'Delete', exact: true }).click();
	await shot(page, 'ux', 'phone-meal-delete-dialog');
	await openWeek(page, WEEKS.ux);
	await openAdd(page, 'Mon breakfast');
	await dialog(page).getByRole('tab', { name: 'Meal' }).click();
	await dialog(page).getByLabel('Search meals').fill(name);
	await dialog(page)
		.getByRole('radio', { name: new RegExp(name) })
		.check();
	await noPlanOverflow(page);
	await shot(page, 'ux', 'phone-add-dialog');
	await dialog(page).getByRole('button', { name: 'Add meal' }).click();
	await expect(dialog(page)).toHaveCount(0);
	await expect(entries(page, 'Mon breakfast')).toHaveCount(2);
	await noPlanOverflow(page);
	await shot(page, 'ux', 'phone-plan-slot', slot(page, 'Mon breakfast'));
	await page.getByRole('button', { name: 'Save Mon breakfast as a meal' }).click();
	await shot(page, 'ux', 'phone-save-as-meal');
	await page.keyboard.press('Escape');
	await open(page, `/nutrition?week=${WEEKS.ux}`);
	await page.getByRole('radio', { name: 'Meal', exact: true }).check();
	await page.locator('#log-meal').selectOption({ label: name });
	await shot(page, 'ux', 'phone-quick-log', page.getByRole('button', { name: 'Log it' }));
	await noOverflow(page);
});

test('phone width: a very long unbroken word fits', async ({ page }) => {
	const word = nm('word-Averyveryveryveryveryveryveryveryveryveryveryverylongfoodname');
	await createFood(page, word, 100);
	await page.setViewportSize({ width: 375, height: 812 });
	const id = await createMeal(page, nm('word-meal'), [{ food: word, amount: '10', unit: 'g' }]);
	for (const path of ['/meals', `/meals/${id}`, `/foods?q=${word}`]) {
		await open(page, path);
		const over = await page.evaluate(
			() => document.documentElement.scrollWidth - window.innerWidth
		);
		expect(over, `overflow on ${path.split('?')[0]}`).toBeLessThanOrEqual(0);
		if (path === '/meals')
			await shot(page, 'ux', 'phone-long-word', mealCard(page, nm('word-meal')));
	}
});

test('keyboard: create, reorder, add from the dialog, save a slot', async ({ page }) => {
	const a = nm('kb-apple');
	const b = nm('kb-banana');
	await createFood(page, a, 100);
	await createFood(page, b, 100);
	const name = nm('kb-meal');
	await open(page, '/meals/new');
	await page.locator('#meal-name').focus();
	await page.keyboard.type(name);
	for (const [food, amount] of [
		[a, '10'],
		[b, '20']
	]) {
		await page.locator('#meal-food-search').focus();
		await page.keyboard.press('Control+a');
		await page.keyboard.type(food);
		await page.keyboard.press('Enter');
		await expect(page.getByRole('list', { name: 'Foods found' })).toBeVisible();
		await tabTo(page, new RegExp(`^BUTTON ${food}`));
		await page.keyboard.press('Enter');
		// Focus lands in the amount field of the new row.
		await expect(page.getByLabel(`Amount of ${food}`, { exact: true })).toBeFocused();
		await page.keyboard.type(amount);
	}
	await tabTo(page, new RegExp(`^BUTTON Move ${b} up`));
	await page.keyboard.press('Enter');
	await expect.poll(() => formItems(page)).toEqual([b, a]);
	console.log('NOTE focus after move:', await focused(page));
	await shot(page, 'ux', 'keyboard-meal-form');
	await tabTo(page, /^BUTTON Save meal/);
	await page.keyboard.press('Enter');
	await page.waitForURL((u) => !u.pathname.endsWith('/meals/new'));
	const id = await mealId(page, name);
	expect(id).toBeTruthy();

	await openWeek(page, WEEKS.ux);
	await slot(page, 'Wed breakfast').getByRole('button', { name: 'Add to Wed breakfast' }).focus();
	await page.keyboard.press('Enter');
	await expect(dialog(page)).toBeVisible();
	await tabTo(page, /^BUTTON Recipe$/);
	for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight');
	await expect(dialog(page).getByRole('tab', { name: 'Meal' })).toBeFocused();
	await tabTo(page, /^INPUT Search meals/);
	await page.keyboard.type(name);
	await page.keyboard.press('Tab');
	await page.keyboard.press('Space');
	await tabTo(page, /^BUTTON Add meal/);
	await shot(page, 'ux', 'keyboard-add-dialog');
	await page.keyboard.press('Enter');
	await expect(dialog(page)).toHaveCount(0);
	await expect(entries(page, 'Wed breakfast')).toHaveCount(2);
	console.log('NOTE focus after add meal:', await focused(page));

	const saveButton = page.getByRole('button', { name: 'Save Wed breakfast as a meal' });
	await saveButton.focus();
	await shot(page, 'ux', 'keyboard-save-as-meal-focus', saveButton);
	await page.keyboard.press('Enter');
	await expect(dialog(page)).toBeVisible();
	console.log('NOTE focus in save dialog:', await focused(page));
	await page.keyboard.press('Escape');
	await expect(dialog(page)).toHaveCount(0);
	console.log('NOTE focus after escape:', await focused(page));
});

test('regression: sign in and out, every top-level page', async ({ browser }) => {
	const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
	const page = await context.newPage();
	const errors: string[] = [];
	page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
	page.on('pageerror', (e) => errors.push(e.message));
	page.on('response', (r) => r.status() >= 500 && errors.push(`${r.status()} ${r.url()}`));
	await signIn(page, credentials().user);
	for (const [path, heading] of [
		['/plan', /\d/],
		['/recipes', /Recipes/],
		['/grocery', /Grocery/],
		['/leftovers', /Leftovers/],
		['/nutrition', /Nutrition/],
		['/foods', /My foods/],
		['/meals', /My meals/]
	] as const) {
		await open(page, path);
		await expect(page.getByRole('heading', { level: 1 }).first()).toContainText(heading);
		await shot(page, 'regression', path.slice(1));
	}
	await signOut(page);
	console.log('NOTE console errors:', JSON.stringify(errors));
	expect(errors).toEqual([]);
	await context.close();
});

test('regression: cook, leftover, grocery and nutrition basics', async ({ page }) => {
	const title = nm('reg-recipe');
	await createRecipe(page, title, 4, ['2 cup qareglentils']);
	const food = nm('reg-food');
	await createFood(page, food, 100);
	const week = WEEKS.regression;
	await openWeek(page, week);
	await addCook(page, 'Mon dinner', title, 4, 1);
	await addLeftover(page, 'Tue dinner', title, 2);
	await openAdd(page, 'Mon lunch');
	await dialog(page).getByRole('tab', { name: 'Food' }).click();
	await dialog(page).getByLabel('Search foods').fill(food);
	await dialog(page)
		.getByRole('radio', { name: new RegExp(food) })
		.check();
	await dialog(page).getByLabel('Amount').fill('250');
	await dialog(page).getByRole('button', { name: 'Add food' }).click();
	await expect(dialog(page)).toHaveCount(0);
	await open(page, '/leftovers');
	await expect(page.getByTestId('leftover-batch').filter({ hasText: title })).toContainText(
		/1\s*free of\s*3/
	);
	await open(page, `/grocery?week=${week}`);
	const lentils = page.getByTestId('grocery-item').filter({ hasText: 'qareglentils' });
	await expect(lentils).toContainText('2 cup');
	await expect(page.getByTestId('grocery-item').filter({ hasText: food })).toContainText('250 g');
	await shot(page, 'regression', 'grocery-basics', lentils);
	await open(page, `/nutrition?week=${week}`);
	await expect(page.locator(`tr[data-day="${week}"]`)).toHaveAttribute('data-total', '250');
	await expect(page.locator(`tr[data-day="${addDays(week, 1)}"]`)).toContainText('partial');
	await shot(page, 'regression', 'nutrition-basics');
});

test('regression: a recipe or food that was never saved in a meal still deletes', async ({
	page
}) => {
	const food = nm('plain-food');
	const id = await createFood(page, food, 100);
	await open(page, `/foods/${id}`);
	await page.getByRole('button', { name: 'Delete', exact: true }).click();
	await expect(page.getByRole('dialog')).not.toContainText('saved meal');
	await page.getByRole('button', { name: 'Delete food' }).click();
	await page.waitForURL(/\/foods$/);
});
