// Capability saved-meals: adding to the plan, leftovers, all-or-nothing and logging.
import type { Page } from '@playwright/test';
import {
	addCook,
	addDays,
	addMealTo,
	batch,
	createFood,
	createMeal,
	createRecipe,
	dayTotal,
	dialog,
	entries,
	expect,
	formItems,
	logMeal,
	logRows,
	mealCard,
	nm,
	open,
	openMealTab,
	openWeek,
	post,
	shot,
	slot,
	test,
	WEEKS
} from './support';

test.setTimeout(240_000);
const CAP = 'saved-meals';

const eggBread = async (page: Page, tag: string) => {
	const egg = nm(`${tag}-Egg`);
	const bread = nm(`${tag}-Bread`);
	await createFood(page, egg, 140, [['each', 50]]);
	await createFood(page, bread, 200, [['slice', 40]]);
	const name = nm(`${tag}-breakfast`);
	const id = await createMeal(page, name, [
		{ food: egg, amount: '2', unit: 'each' },
		{ food: bread, amount: '1', unit: 'slice' }
	]);
	return { egg, bread, name, id };
};

const granolaMeal = async (page: Page, tag: string, servings: string) => {
	const granola = nm(`${tag}-granola`);
	await createRecipe(page, granola, 4);
	const name = nm(`${tag}-gmeal`);
	const id = await createMeal(page, name, [{ recipe: granola, n: servings }]);
	return { granola, name, id };
};

const free = async (page: Page, title: string, n: number) => {
	const b = await batch(page, title);
	await expect(b).toHaveCount(1);
	await expect(b).toContainText(new RegExp(`${n}\\s*free of`));
	return b;
};

const groceryText = async (page: Page, week: string, name: string) => {
	await open(page, `/grocery?week=${week}`);
	const rows = page.getByTestId('grocery-item').filter({ hasText: new RegExp(name, 'i') });
	return (await rows.allInnerTexts()).join(' | ').replace(/\s+/g, ' ');
};

test('Add a meal of foods, then Change one day', async ({ page }) => {
	const m = await eggBread(page, 'add');
	const date = addDays(WEEKS.plan, 3);
	const before = await dayTotal(page, WEEKS.plan, date);
	// One entry already in the slot: the meal's items go after it.
	const first = nm('add-already');
	await createFood(page, first, 100);
	await openWeek(page, WEEKS.plan);
	await openMealTab(page, WEEKS.plan, 'Thu breakfast');
	const radio = dialog(page).getByRole('radio', { name: new RegExp(m.name) });
	const option = dialog(page).locator('label').filter({ hasText: m.name });
	await expect(option).toContainText(m.egg);
	await expect(option).toContainText(m.bread);
	await expect(option).toContainText('220 kcal');
	await radio.check();
	await shot(page, CAP, 'add-a-meal-of-foods-dialog');
	await dialog(page).getByRole('button', { name: 'Add meal' }).click();
	await expect(dialog(page)).toHaveCount(0);
	await expect(entries(page, 'Thu breakfast')).toHaveCount(2);
	await expect(entries(page, 'Thu breakfast').nth(0)).toContainText(m.egg);
	await expect(entries(page, 'Thu breakfast').nth(0)).toContainText('2 each');
	await expect(entries(page, 'Thu breakfast').nth(1)).toContainText(m.bread);
	await expect(entries(page, 'Thu breakfast').nth(1)).toContainText('1 slice');
	for (const e of await entries(page, 'Thu breakfast').all())
		await expect(e).toHaveAttribute('data-kind', 'food');
	await shot(page, CAP, 'add-a-meal-of-foods', slot(page, 'Thu breakfast'));
	expect((await dayTotal(page, WEEKS.plan, date)) - before).toBe(220);
	expect(await groceryText(page, WEEKS.plan, m.egg)).toMatch(/2/);
	expect(await groceryText(page, WEEKS.plan, m.bread)).toMatch(/1 slice/);
	await open(page, `/grocery?week=${WEEKS.plan}`);
	await shot(
		page,
		CAP,
		'add-a-meal-of-foods-grocery',
		page.getByTestId('grocery-item').filter({ hasText: m.egg })
	);

	// Change one day
	await openWeek(page, WEEKS.plan);
	await slot(page, 'Thu breakfast')
		.getByRole('button', { name: `Remove ${m.bread}, Thu breakfast` })
		.click();
	await expect(entries(page, 'Thu breakfast')).toHaveCount(1);
	await expect(entries(page, 'Thu breakfast')).toContainText(m.egg);
	await shot(page, CAP, 'change-one-day', slot(page, 'Thu breakfast'));
	await open(page, `/meals/${m.id}`);
	expect(await formItems(page)).toEqual([m.egg, m.bread]);
});

test('Meal items go after the entries already in the slot', async ({ page }) => {
	const m = await eggBread(page, 'after');
	const other = nm('after-existing');
	await createFood(page, other, 100);
	await createMeal(page, nm('after-single'), [{ food: other, amount: '10', unit: 'g' }]);
	await addMealTo(page, WEEKS.plan, 'Fri lunch', nm('after-single'));
	await addMealTo(page, WEEKS.plan, 'Fri lunch', m.name);
	await openWeek(page, WEEKS.plan);
	const e = entries(page, 'Fri lunch');
	await expect(e).toHaveCount(3);
	await expect(e.nth(0)).toContainText(other);
	await expect(e.nth(1)).toContainText(m.egg);
	await expect(e.nth(2)).toContainText(m.bread);
	await shot(page, CAP, 'extra-order-after-existing', slot(page, 'Fri lunch'));
});

test('Leftovers cover it', async ({ page }) => {
	const m = await granolaMeal(page, 'cover', '1');
	const sunday = addDays(WEEKS.cover, -1);
	const prevMonday = addDays(WEEKS.cover, -7);
	expect(sunday > prevMonday).toBe(true);
	await openWeek(page, prevMonday);
	await addCook(page, 'Sun dinner', m.granola, 4, 1);
	await free(page, m.granola, 3);
	await addMealTo(page, WEEKS.cover, 'Mon breakfast', m.name);
	await openWeek(page, WEEKS.cover);
	const e = entries(page, 'Mon breakfast').filter({ hasText: m.granola });
	await expect(e).toHaveAttribute('data-kind', 'leftover');
	await expect(e).toContainText('1 serving');
	await shot(page, CAP, 'leftovers-cover-it', slot(page, 'Mon breakfast'));
	await free(page, m.granola, 2);
	await shot(page, CAP, 'leftovers-cover-it-batch', await batch(page, m.granola));
	expect(await groceryText(page, WEEKS.cover, 'rice')).not.toContain(m.granola);
	await open(page, `/grocery?week=${WEEKS.cover}`);
	await expect(page.getByText(m.granola)).toHaveCount(0);
	await shot(page, CAP, 'leftovers-cover-it-grocery');
});

test('Nothing cooked yet', async ({ page }) => {
	const m = await granolaMeal(page, 'nocook', '1');
	await addMealTo(page, WEEKS.nothing, 'Tue breakfast', m.name);
	await openWeek(page, WEEKS.nothing);
	const e = entries(page, 'Tue breakfast').filter({ hasText: m.granola });
	await expect(e).toHaveAttribute('data-kind', 'cook');
	await expect(e).toContainText('cook 1 · eat 1');
	await shot(page, CAP, 'nothing-cooked-yet', slot(page, 'Tue breakfast'));
});

test('Batch too small', async ({ page }) => {
	const m = await granolaMeal(page, 'small', '2');
	await openWeek(page, WEEKS.small);
	await addCook(page, 'Mon dinner', m.granola, 2, 1);
	await addMealTo(page, WEEKS.small, 'Tue breakfast', m.name);
	await openWeek(page, WEEKS.small);
	const e = entries(page, 'Tue breakfast').filter({ hasText: m.granola });
	await expect(e).toHaveAttribute('data-kind', 'cook');
	await expect(e).toContainText('cook 2 · eat 2');
	await shot(page, CAP, 'batch-too-small', slot(page, 'Tue breakfast'));
	const b = await batch(page, m.granola);
	await expect(b.filter({ hasText: /1\s*free of\s*1/ })).toHaveCount(1);
	await shot(page, CAP, 'batch-too-small-batch', b.first());
});

test('Batch past its eat-by', async ({ page }) => {
	const m = await granolaMeal(page, 'late', '1');
	await openWeek(page, WEEKS.late);
	await addCook(page, 'Mon dinner', m.granola, 4, 1); // eat by Fri
	await addMealTo(page, WEEKS.late, 'Sat breakfast', m.name);
	await openWeek(page, WEEKS.late);
	const e = entries(page, 'Sat breakfast').filter({ hasText: m.granola });
	await expect(e).toHaveAttribute('data-kind', 'cook');
	await expect(e).toContainText('cook 1 · eat 1');
	await shot(page, CAP, 'batch-past-its-eat-by', slot(page, 'Sat breakfast'));
	const b = await batch(page, m.granola);
	await expect(b.filter({ hasText: /3\s*free of\s*3/ })).toHaveCount(1);
	// Boundary: on the eat-by day itself the batch still qualifies.
	await addMealTo(page, WEEKS.late, 'Fri breakfast', m.name);
	await openWeek(page, WEEKS.late);
	await expect(entries(page, 'Fri breakfast').filter({ hasText: m.granola })).toHaveAttribute(
		'data-kind',
		'leftover'
	);
});

test('Two batches', async ({ page }) => {
	const m = await granolaMeal(page, 'two', '1');
	// Sat of the week before -> eat by Wed; Mon -> eat by Fri.
	await openWeek(page, WEEKS.two);
	await addCook(page, 'Mon dinner', m.granola, 3, 1);
	await openWeek(page, WEEKS.twoPrev);
	await addCook(page, 'Sat dinner', m.granola, 3, 1);
	await addMealTo(page, WEEKS.two, 'Tue breakfast', m.name);
	await openWeek(page, WEEKS.two);
	await expect(entries(page, 'Tue breakfast').filter({ hasText: m.granola })).toHaveAttribute(
		'data-kind',
		'leftover'
	);
	const b = await batch(page, m.granola);
	await expect(b).toHaveCount(2);
	const sooner = b.filter({ hasText: /eat by Wed/ });
	const later = b.filter({ hasText: /eat by Fri/ });
	await expect(sooner).toContainText(/1\s*free of/);
	await expect(later).toContainText(/2\s*free of/);
	await shot(page, CAP, 'two-batches', sooner);
});

test('Unit no longer exists', async ({ page }) => {
	const bar = nm('unit-Protein bar');
	const barId = await createFood(page, bar, 400, [['bar', 50]]);
	const other = nm('unit-other');
	await createFood(page, other, 100);
	const name = nm('unit-meal');
	await createMeal(page, name, [
		{ food: other, amount: '10', unit: 'g' },
		{ food: bar, amount: '1', unit: 'bar' }
	]);
	await open(page, `/foods/${barId}/edit`);
	await page.getByRole('button', { name: 'Remove unit bar' }).click();
	await page.getByRole('button', { name: /^Save/ }).click();
	await page.waitForURL(new RegExp(`/foods/${barId}$`));
	await expect(page.locator('[data-units]')).not.toContainText('bar =');
	await openMealTab(page, WEEKS.unit, 'Mon breakfast');
	await dialog(page)
		.getByRole('radio', { name: new RegExp(name) })
		.check();
	await dialog(page).getByRole('button', { name: 'Add meal' }).click();
	const msg = dialog(page).getByRole('alert').first();
	await expect(msg).toContainText(bar);
	await expect(msg).toContainText(/fix/i);
	await shot(page, CAP, 'unit-no-longer-exists');
	await openWeek(page, WEEKS.unit);
	await expect(entries(page, 'Mon breakfast')).toHaveCount(0);

	// The log is all or nothing too.
	await open(page, `/nutrition?week=${WEEKS.unit}`);
	await page.getByRole('radio', { name: 'Meal', exact: true }).check();
	await page.locator('#log-meal').selectOption({ label: name });
	await page.getByRole('button', { name: 'Log it' }).click();
	await expect(page.getByText(new RegExp(`${bar}.*fix|fix.*${bar}`, 'i')).first()).toBeVisible();
	await expect(logRows(page, 'qa-sm-r')).toHaveCount(0);
	await shot(page, CAP, 'unit-no-longer-exists-log');
});

test('Last serving taken at the same time', async ({ page }) => {
	const m = await granolaMeal(page, 'race', '1');
	await openWeek(page, WEEKS.race);
	const results: string[] = [];
	// Three rounds, each with its own batch holding exactly one free serving.
	for (const [day, offset] of [
		['Mon', 0],
		['Tue', 1],
		['Wed', 2]
	] as const) {
		await openWeek(page, WEEKS.race);
		await addCook(page, `${day} breakfast`, m.granola, 2, 1);
		const date = addDays(WEEKS.race, offset);
		const send = (s: string) =>
			post(page, `/plan?week=${WEEKS.race}&/addMeal`, [
				['date', date],
				['slot', s],
				['mealId', m.id]
			]);
		const res = await Promise.all([send('lunch'), send('dinner')]);
		for (const r of res) expect(r.body).toContain('"type":"success"');
		await openWeek(page, WEEKS.race);
		const kinds = [];
		for (const s of ['lunch', 'dinner']) {
			const e = entries(page, `${day} ${s}`);
			await expect(e).toHaveCount(1);
			kinds.push(await e.getAttribute('data-kind'));
		}
		results.push(kinds.sort().join('+'));
		await shot(page, CAP, 'last-serving-taken-at-the-same-time', slot(page, `${day} dinner`));
		// Use up any other free servings so the next round starts from one batch.
		expect(kinds).toEqual(['cook', 'leftover']);
	}
	console.log('NOTE race rounds', results.join(', '));
	const b = await batch(page, m.granola);
	await expect(b.filter({ hasText: /-\d+\s*free/ })).toHaveCount(0);
});

test('Empty meal', async ({ page }) => {
	const food = nm('empty-only');
	const foodId = await createFood(page, food, 100);
	const name = nm('empty-meal');
	const id = await createMeal(page, name, [{ food, amount: '10', unit: 'g' }]);
	await open(page, `/foods/${foodId}`);
	await page.getByRole('button', { name: 'Delete', exact: true }).click();
	await page.getByRole('button', { name: 'Delete food' }).click();
	await page.waitForURL(/\/foods$/);
	await open(page, '/meals');
	await expect(mealCard(page, name)).toContainText(/no items/i);
	await shot(page, CAP, 'empty-meal', mealCard(page, name));
	await openMealTab(page, WEEKS.unit, 'Tue breakfast');
	await expect(dialog(page).getByRole('radio', { name: new RegExp(name) })).toBeDisabled();
	await expect(dialog(page).getByRole('button', { name: 'Add meal' })).toBeDisabled();
	await shot(page, CAP, 'empty-meal-dialog');
	await open(page, `/nutrition?week=${WEEKS.unit}`);
	await page.getByRole('radio', { name: 'Meal', exact: true }).check();
	await expect(page.locator(`#log-meal option[value="${id}"]`)).toBeDisabled();
	// Direct requests: the server refuses an empty meal too.
	const planned = await post(page, `/plan?week=${WEEKS.unit}&/addMeal`, [
		['date', WEEKS.unit],
		['slot', 'snack'],
		['mealId', id]
	]);
	expect(planned.body).toContain('"type":"failure"');
	const logged = await post(page, `/nutrition?week=${WEEKS.unit}&/log`, [
		['week', WEEKS.unit],
		['kind', 'meal'],
		['mealId', id],
		['date', WEEKS.unit],
		['slot', '']
	]);
	expect(logged.body).toContain('"type":"failure"');
});

test('Log a meal, then Delete one entry', async ({ page }) => {
	const m = await eggBread(page, 'log');
	const wed = addDays(WEEKS.log, 2);
	const before = await dayTotal(page, WEEKS.log, wed);
	await logMeal(page, WEEKS.log, wed, m.name);
	await expect(logRows(page, m.egg)).toHaveCount(1);
	await expect(logRows(page, m.bread)).toHaveCount(1);
	await expect(logRows(page, m.egg)).toContainText('140 kcal');
	await expect(logRows(page, m.bread)).toContainText('80 kcal');
	await shot(page, CAP, 'log-a-meal', logRows(page, m.egg));
	expect((await dayTotal(page, WEEKS.log, wed)) - before).toBe(220);
	await openWeek(page, WEEKS.log);
	await expect(page.getByTestId('plan-entry').filter({ hasText: m.egg })).toHaveCount(0);

	// Numbers are fixed when logged: editing the food does not change them.
	await open(page, '/foods?q=' + encodeURIComponent(m.egg));
	await page.getByRole('link', { name: new RegExp(m.egg) }).click();
	await page.getByRole('link', { name: 'Edit' }).click();
	await page.getByRole('radio', { name: 'Per 100 g' }).check();
	await page.getByLabel('Calories (kcal)', { exact: true }).fill('999');
	await page.getByRole('button', { name: /^Save/ }).click();
	await page.waitForLoadState('networkidle');
	await open(page, `/nutrition?week=${WEEKS.log}`);
	await expect(logRows(page, m.egg)).toContainText('140 kcal');

	await page.getByRole('button', { name: `Delete ${m.bread}` }).click();
	await expect(logRows(page, m.bread)).toHaveCount(0);
	await expect(logRows(page, m.egg)).toHaveCount(1);
	await shot(page, CAP, 'delete-one-entry', logRows(page, m.egg));
});

test('Leftovers untouched', async ({ page }) => {
	const m = await granolaMeal(page, 'logleft', '1');
	await openWeek(page, WEEKS.logLeft);
	await addCook(page, 'Mon dinner', m.granola, 4, 1);
	await free(page, m.granola, 3);
	await logMeal(page, WEEKS.logLeft, addDays(WEEKS.logLeft, 1), m.name);
	await expect(logRows(page, m.granola)).toHaveCount(1);
	await free(page, m.granola, 3);
	await shot(page, CAP, 'leftovers-untouched', await batch(page, m.granola));
	await openWeek(page, WEEKS.logLeft);
	await expect(
		page.getByTestId('plan-entry').filter({ hasText: m.granola, visible: true })
	).toHaveCount(1);
});
