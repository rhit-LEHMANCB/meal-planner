// Unit choices in the plan and quick log, and logging. No AI imports are used.
// Day totals need an empty week: run cleanup.spec.ts (QA_CLEANUP=1) after each run.
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import {
	dialog,
	openAdd,
	openWeek,
	postAction,
	searchFood,
	slot
} from '../weekly-plan-leftovers/support';
import {
	createFood,
	NAME,
	credentials,
	fillRow,
	linkFood,
	open,
	saveRecipe,
	shot,
	signIn
} from './support';

test.describe.configure({ mode: 'default' });
test.setTimeout(240_000);

const WEEK = '2032-02-02'; // Monday, far in the future
const D = { mon: WEEK, tue: '2032-02-03', wed: '2032-02-04' };

let context: BrowserContext;
let page: Page;
let flourId = '';
let eachId = '';
test.beforeAll(async ({ browser }) => {
	context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
	page = await context.newPage();
	await signIn(page, credentials().user);
});
test.afterAll(async () => context.close());

const choices = async (food: string) => {
	await openWeek(page, WEEK);
	await openAdd(page, 'Mon breakfast');
	await searchFood(page, food);
	await dialog(page)
		.getByRole('radio', { name: new RegExp(food) })
		.check();
	return dialog(page).getByLabel('Unit').locator('option').allTextContents();
};

const dayTotal = async (date: string) => {
	await open(page, `/nutrition?week=${WEEK}`);
	return Number(await page.locator(`tr[data-day="${date}"]`).getAttribute('data-total'));
};

test('create the foods', async () => {
	flourId = await createFood(page, `${NAME}planflour`, [['cup', 125]]);
	eachId = await createFood(page, `${NAME}planeach`, [['each', 100]]);
	await createFood(page, `${NAME}nounits`);
	await createFood(page, `${NAME}Greek yogurt`);
	await createFood(page, `${NAME}apple`, [['each', 182]], 52);
});

test('unit choices in the plan Add dialog', async () => {
	const flour = await choices(`${NAME}planflour`);
	await shot(page, 'foods-food-with-one-volume', false);
	expect([...flour].sort()).toEqual(['cup', 'g', 'ml', 'tbsp', 'tsp']);
	const each = await choices(`${NAME}planeach`);
	await shot(page, 'foods-food-with-an-extra-unit', false);
	expect(each).toEqual(['g', 'each']);
	const none = await choices(`${NAME}nounits`);
	await shot(page, 'foods-custom-food', false);
	expect(none).toEqual(['g']);
});

test('duplicate unit is refused', async () => {
	await open(page, `/foods/${eachId}/edit`);
	for (const i of [1, 2]) {
		await page.getByRole('button', { name: 'Add unit' }).click();
		const r = page.locator('[data-unit-row]').nth(i);
		await r.locator('input[name="unitName"]').fill('bar');
		await r.locator('input[name="unitGrams"]').fill('40');
	}
	await page.getByRole('button', { name: /^Save/ }).click();
	await expect(page.getByText(/already/i).first()).toBeVisible();
	await shot(page, 'foods-duplicate-unit');
	await open(page, `/foods/${eachId}`);
	await expect(page.locator('[data-units]')).not.toContainText('bar');
});

const addFood = async (where: string, name: string, amount: string, unit: string) => {
	await openWeek(page, WEEK);
	await openAdd(page, where);
	await searchFood(page, name);
	await dialog(page)
		.getByRole('radio', { name: new RegExp(name) })
		.check();
	await dialog(page).getByLabel('Amount').fill(amount);
	await dialog(page).getByLabel('Unit').selectOption(unit);
	await dialog(page).getByRole('button', { name: 'Add food' }).click();
	await expect(dialog(page)).toHaveCount(0);
};

test('plan: add a food in grams, then volumes count the right weight', async () => {
	await addFood('Mon breakfast', `${NAME}Greek yogurt`, '170', 'g');
	await expect(slot(page, 'Mon breakfast')).toContainText(`${NAME}Greek yogurt`);
	await expect(slot(page, 'Mon breakfast')).toContainText('170 g');
	await shot(page, 'meal-plan-add-a-food-in-grams');
	expect(await dayTotal(D.mon)).toBe(170);
	await addFood('Mon lunch', `${NAME}planflour`, '16', 'tbsp'); // 125 g
	await expect(slot(page, 'Mon lunch')).toContainText('16 tbsp');
	expect(await dayTotal(D.mon)).toBe(295);
	await addFood('Mon dinner', `${NAME}planflour`, '48', 'tsp'); // 125 g
	expect(await dayTotal(D.mon)).toBe(420);
	await addFood('Mon snack', `${NAME}planflour`, '100', 'ml'); // 52.8 g
	expect(Math.abs((await dayTotal(D.mon)) - 473)).toBeLessThanOrEqual(1);
	await openWeek(page, WEEK);
	await shot(page, 'meal-plan-volume-units-planned');
});

test('plan: a unit the food does not have is refused', async () => {
	await openWeek(page, WEEK);
	const before = await dayTotal(D.wed);
	for (const [foodId, unit] of [
		[eachId, 'tbsp'],
		[flourId, 'each']
	]) {
		const r = await postAction(page, `/plan?week=${WEEK}&/addFood`, {
			date: D.wed,
			slot: 'lunch',
			foodId,
			amount: '2',
			unit
		});
		console.log(`NOTE unit ${unit}: ${r.status} ${r.body.slice(0, 300)}`);
		expect(r.body).toContain('"type":"failure"');
	}
	expect(await dayTotal(D.wed)).toBe(before);
	await openWeek(page, WEEK);
	await expect(slot(page, 'Wed lunch').getByTestId('plan-entry')).toHaveCount(0);
	await shot(page, 'meal-plan-unit-the-food-does-not-have');
});

const logFood = async (food: string, amount: string, unit: string, date: string) => {
	await open(page, `/nutrition?week=${WEEK}`);
	const form = page.locator('form').filter({ has: page.locator('#log-food-search') });
	await page.locator('#log-food-search').fill(food);
	await form.getByRole('button', { name: 'Search', exact: true }).click();
	await page
		.getByRole('list', { name: 'Foods found' })
		.getByRole('button', { name: new RegExp(food) })
		.click();
	await page.locator('#log-amount').fill(amount);
	await page.locator('#log-unit').selectOption(unit);
	await page.locator('#log-date').selectOption(date);
	await page.getByRole('button', { name: 'Log it' }).click();
};

test('quick log: unit choices, log a food, invalid amount', async () => {
	await open(page, `/nutrition?week=${WEEK}`);
	await page.locator('#log-food-search').fill(`${NAME}planflour`);
	await page.locator('#log-food-search').press('Enter');
	await page.getByRole('list', { name: 'Foods found' }).getByRole('button').first().click();
	const units = await page.locator('#log-unit option').allTextContents();
	await shot(page, 'foods-volume-units-in-quick-log');
	expect([...units].sort()).toEqual(['cup', 'g', 'ml', 'tbsp', 'tsp']);

	const before = await dayTotal(D.tue);
	await logFood(`${NAME}apple`, '1', 'each', D.tue);
	await expect(page.getByRole('status').filter({ hasText: 'Logged.' })).toBeVisible();
	expect((await dayTotal(D.tue)) - before).toBe(95);
	await shot(page, 'nutrition-log-a-food');
	await logFood(`${NAME}planflour`, '4', 'tbsp', D.tue); // 31.25 g
	await expect(page.getByRole('status').filter({ hasText: 'Logged.' })).toBeVisible();
	const t = (await dayTotal(D.tue)) - before;
	expect(Math.abs(t - 126)).toBeLessThanOrEqual(1);
	await shot(page, 'nutrition-log-a-volume');
	await logFood(`${NAME}apple`, '0', 'g', D.tue);
	await expect(page.getByText(/(greater|more) than 0/i)).toBeVisible();
	await shot(page, 'nutrition-invalid-amount');
	expect((await dayTotal(D.tue)) - before).toBe(t);
});

test('log a recipe, and the entry keeps its numbers', async () => {
	await open(page, '/recipes/new');
	await page.getByLabel('Title').fill(`${NAME}400kcal`);
	await page.getByLabel('Servings').fill('1');
	await fillRow(page, 1, { amount: '400', unit: 'g', name: 'thing' });
	await linkFood(page, 1, `${NAME}nounits`);
	await saveRecipe(page);
	const url = new URL(page.url()).pathname;
	const before = await dayTotal(D.wed);
	await page.getByRole('radio', { name: 'Recipe' }).check();
	await page.locator('#log-recipe').selectOption({ label: `${NAME}400kcal` });
	await page.locator('#log-servings').fill('1.5');
	await page.locator('#log-date').selectOption(D.wed);
	await page.getByRole('button', { name: 'Log it' }).click();
	await expect(page.getByRole('status').filter({ hasText: 'Logged.' })).toBeVisible();
	expect((await dayTotal(D.wed)) - before).toBe(600);
	await shot(page, 'nutrition-log-a-recipe');

	await open(page, `${url}/edit`);
	await fillRow(page, 2, { amount: '100', unit: 'g', name: 'more' });
	await linkFood(page, 2, `${NAME}nounits`);
	await saveRecipe(page, 'Save changes');
	expect((await dayTotal(D.wed)) - before).toBe(600);
	await shot(page, 'nutrition-snapshot-at-log-time');
});
