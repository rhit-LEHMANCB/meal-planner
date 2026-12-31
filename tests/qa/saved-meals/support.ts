// Helpers for the saved-meals QA specs.
import type { Locator, Page } from '@playwright/test';
import { credentials, open } from '../helpers';
import { fillRow } from '../ai-recipe-import/support';
import {
	BASE,
	dialog,
	expect,
	openAdd,
	openWeek,
	searchFood,
	slot
} from '../weekly-plan-leftovers/support';

export {
	addCook,
	addDays,
	addExistingFood,
	addLeftover,
	BASE,
	dialog,
	entryIn,
	expect,
	FAKE_ID,
	openAdd,
	openWeek,
	slot,
	stateFor,
	test
} from '../weekly-plan-leftovers/support';
export { open };

export const PREFIX = 'qa-sm-';
export const RUN = process.env.QA_RUN ?? 'r1';
/** A unique, recognisable name for data this run creates. */
export const nm = (tag: string) => `${PREFIX}${RUN}-${tag}`;
export const SHOTS = 'openspec/changes/saved-meals/qa/screenshots';

/** Far-future Mondays, one block per spec file, so files can run side by side. */
export const WEEKS = {
	save1: '2033-01-03',
	save2: '2033-01-10',
	edit: '2033-01-17',
	plan: '2033-02-07',
	planPrev: '2033-01-31',
	cover: '2033-02-14',
	nothing: '2033-02-21',
	small: '2033-02-28',
	late: '2033-03-07',
	twoPrev: '2033-03-14',
	two: '2033-03-21',
	race: '2033-03-28',
	unit: '2033-04-04',
	log: '2033-04-11',
	logLeft: '2033-04-18',
	food: '2033-04-25',
	recipe: '2033-05-02',
	privacy: '2033-05-09',
	ux: '2033-05-16',
	regression: '2033-05-23',
	long: '2033-06-06',
	longEdit: '2033-06-13',
	longRefused: '2033-06-20',
	longNotice: '2033-06-27',
	longGrid: '2033-07-04',
	longOther: '2033-07-11',
	longNutrition: '2033-07-18',
	longLeft: '2033-07-25',
	longGrocery: '2033-08-01',
	longBehave: '2033-08-08',
	longShared: '2033-08-15',
	crAdd: '2033-09-05',
	crLeft: '2033-09-12',
	crGrocery: '2033-09-19',
	crGrid: '2033-09-26',
	crKeys: '2033-10-03'
};

/** Screenshot of the viewport with any email address replaced. */
export const shot = async (page: Page, capability: string, slug: string, focus?: Locator) => {
	await page.evaluate(() => {
		const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
		for (let n = walker.nextNode(); n; n = walker.nextNode())
			if (n.nodeValue && /\S+@\S+/.test(n.nodeValue))
				n.nodeValue = n.nodeValue.replace(/\S+@\S+/g, 'qa-user@example.test');
	});
	if (focus) await focus.scrollIntoViewIfNeeded();
	const c = credentials();
	await page.screenshot({
		path: `${SHOTS}/${capability}-${slug}.png`,
		// In case the page re-renders the address after the replacement above.
		mask: [page.getByText(c.user.email), page.getByText(c.other.email)]
	});
};

export const createFood = async (
	page: Page,
	name: string,
	kcalPer100g: number,
	units: [string, number][] = []
) => {
	await open(page, '/foods/new');
	await page.getByLabel('Name', { exact: true }).fill(name);
	await page.getByRole('radio', { name: 'Per 100 g' }).check();
	await page.getByLabel('Calories (kcal)', { exact: true }).fill(String(kcalPer100g));
	await page.getByLabel('Protein (g)', { exact: true }).fill('0');
	await page.getByLabel('Total carbohydrate (g)', { exact: true }).fill('0');
	await page.getByLabel('Total fat (g)', { exact: true }).fill('0');
	for (const [i, [unit, grams]] of units.entries()) {
		if ((await page.locator('[data-unit-row]').count()) <= i)
			await page.getByRole('button', { name: 'Add unit' }).click();
		const row = page.locator('[data-unit-row]').nth(i);
		await row.locator('input[name="unitName"]').fill(unit);
		await row.locator('input[name="unitGrams"]').fill(String(grams));
	}
	await page.getByRole('button', { name: 'Save food' }).click();
	await page.waitForURL(/\/foods\/(?!new)[^/]+$/);
	return page.url().split('/').pop()!;
};

/** A recipe whose one ingredient is not linked to a food. Returns its id. */
export const createRecipe = async (
	page: Page,
	title: string,
	servings = 4,
	lines = ['1 cup rice']
) => {
	await open(page, '/recipes/new');
	await page.getByLabel('Title').fill(title);
	await page.getByLabel('Servings').fill(String(servings));
	await page.getByLabel('Paste ingredient lines').fill(lines.join('\n'));
	await page.getByRole('button', { name: 'Save recipe' }).click();
	await expect(page.getByRole('heading', { name: title })).toBeVisible();
	return new URL(page.url()).pathname.split('/').pop()!;
};

/** A recipe with each given food linked, `grams` grams each. Returns its id. */
export const createLinkedRecipe = async (
	page: Page,
	title: string,
	servings: number,
	foods: { name: string; grams: number }[]
) => {
	await open(page, '/recipes/new');
	await page.getByLabel('Title').fill(title);
	await page.getByLabel('Servings').fill(String(servings));
	for (const [i, f] of foods.entries()) {
		const n = i + 1;
		await fillRow(page, n, { amount: String(f.grams), unit: 'g', name: `thing ${n}` });
		const li = page.locator(`li[data-row="${n}"]`);
		await li.getByRole('button', { name: new RegExp(`^(Match|Change) food, row ${n}$`) }).click();
		await li.getByLabel(`Find a food for row ${n}`).fill(f.name);
		await li.getByRole('button', { name: 'Search', exact: true }).click();
		await li
			.getByRole('list', { name: `Foods for row ${n}` })
			.getByRole('button', { name: new RegExp(`^\\s*${f.name}(\\s+Yours)?\\s*$`) })
			.click();
		await expect(li.locator('[data-food="linked"]')).toContainText(f.name);
	}
	await page.getByRole('button', { name: 'Save recipe' }).click();
	await expect(page.getByRole('heading', { name: title })).toBeVisible();
	return new URL(page.url()).pathname.split('/').pop()!;
};

export type Item = { food: string; amount: string; unit: string } | { recipe: string; n: string };

export const addItem = async (page: Page, item: Item) => {
	if ('food' in item) {
		await page.locator('#meal-food-search').fill(item.food);
		await page.getByRole('button', { name: 'Search', exact: true }).click();
		await page
			.getByRole('list', { name: 'Foods found' })
			.getByRole('button', { name: new RegExp(`^\\s*${item.food}(\\s+Yours)?\\s*$`) })
			.click();
		await page.getByLabel(`Unit of ${item.food}`, { exact: true }).selectOption(item.unit);
		await page.getByLabel(`Amount of ${item.food}`, { exact: true }).fill(item.amount);
	} else {
		await page.locator('#meal-recipe').selectOption({ label: item.recipe });
		await page.getByRole('button', { name: 'Add recipe' }).click();
		await page.getByLabel(`Servings of ${item.recipe}`, { exact: true }).fill(item.n);
	}
};

export const saveMealForm = async (page: Page) => {
	await page.getByRole('button', { name: 'Save meal' }).click();
};

/** Creates a meal on /meals/new and returns its id. */
export const createMeal = async (page: Page, name: string, items: Item[]) => {
	await open(page, '/meals/new');
	await page.locator('#meal-name').fill(name);
	for (const item of items) await addItem(page, item);
	await saveMealForm(page);
	await page.waitForURL((u) => !u.pathname.endsWith('/meals/new'));
	return mealId(page, name);
};

export const mealCard = (page: Page, name: string) =>
	page.locator('a[data-meal]').filter({ has: page.getByText(name, { exact: true }) });

export const mealId = async (page: Page, name: string) => {
	await open(page, '/meals');
	return (await mealCard(page, name).getAttribute('data-meal'))!;
};

/** The item names in the edit form, in order. */
export const formItems = async (page: Page) =>
	page
		.getByRole('list', { name: 'Items in this meal' })
		.locator('li span.font-bold')
		.allInnerTexts();

export const openMealTab = async (page: Page, week: string, where: string) => {
	await openWeek(page, week);
	await openAdd(page, where);
	await dialog(page).getByRole('tab', { name: 'Meal' }).click();
};

export const addMealTo = async (page: Page, week: string, where: string, name: string) => {
	await openMealTab(page, week, where);
	await dialog(page)
		.getByRole('radio', { name: new RegExp(name) })
		.check();
	await dialog(page).getByRole('button', { name: 'Add meal' }).click();
	await expect(dialog(page)).toHaveCount(0);
	await page.waitForLoadState('networkidle');
};

export const entries = (page: Page, where: string) => slot(page, where).getByTestId('plan-entry');

export const searchPlanFood = async (page: Page, where: string, q: string) => {
	await openAdd(page, where);
	await searchFood(page, q);
};

export const dayTotal = async (page: Page, week: string, date: string) => {
	await open(page, `/nutrition?week=${week}`);
	return Number(await page.locator(`tr[data-day="${date}"]`).getAttribute('data-total'));
};

export const logRows = (page: Page, text: string) =>
	page.locator('li[data-log]').filter({ hasText: text });

export const logMeal = async (page: Page, week: string, date: string, name: string) => {
	await open(page, `/nutrition?week=${week}`);
	await page.getByRole('radio', { name: 'Meal', exact: true }).check();
	await page.locator('#log-meal').selectOption({ label: name });
	await page.locator('#log-date').selectOption(date);
	await page.getByRole('button', { name: 'Log it' }).click();
	await expect(page.getByText('Logged.', { exact: true })).toBeVisible();
};

export const logFood = async (
	page: Page,
	week: string,
	date: string,
	food: string,
	amount: string,
	unit = 'g'
) => {
	await open(page, `/nutrition?week=${week}`);
	await page.locator('#log-food-search').fill(food);
	await page
		.locator('form')
		.filter({ has: page.locator('#log-food-search') })
		.getByRole('button', { name: 'Search', exact: true })
		.click();
	await page
		.getByRole('list', { name: 'Foods found' })
		.getByRole('button', { name: new RegExp(`^\\s*${food}(\\s+Yours)?\\s*$`) })
		.click();
	await page.locator('#log-amount').fill(amount);
	await page.locator('#log-unit').selectOption(unit);
	await page.locator('#log-date').selectOption(date);
	await page.getByRole('button', { name: 'Log it' }).click();
	await expect(page.getByText('Logged.', { exact: true })).toBeVisible();
};

export const batch = async (page: Page, title: string) => {
	await open(page, '/leftovers');
	return page.getByTestId('leftover-batch').filter({ hasText: title });
};

/** Posts a form action directly as the page's session (repeated fields allowed). */
export const post = async (page: Page, path: string, fields: [string, string][]) => {
	const res = await page.request.post(`${BASE}${path}`, {
		data: new URLSearchParams(fields).toString(),
		headers: {
			origin: BASE,
			'x-sveltekit-action': 'true',
			'content-type': 'application/x-www-form-urlencoded'
		},
		maxRedirects: 0
	});
	return { status: res.status(), body: await res.text() };
};
