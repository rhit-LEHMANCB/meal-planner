// Unit conversion and row weights, on recipes typed by hand. No AI imports are used.
// Every food here has 100 kcal per 100 g, so a recipe's calories (1 serving) equal its grams.
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import {
	createFood,
	NAME,
	credentials,
	fillRow,
	gramsField,
	linkFood,
	open,
	perServingKcal,
	row,
	saveRecipe,
	shot,
	shownGrams,
	signIn
} from './support';

test.describe.configure({ mode: 'default' });
test.setTimeout(240_000);

const F = {
	flour: `${NAME}flour`,
	rice: `${NAME}rice`,
	egg: `${NAME}egg`,
	onion: `${NAME}onion`,
	can: `${NAME}beans`,
	paste: `${NAME}paste`,
	plain: `${NAME}plain`,
	scoop: `${NAME}scooppowder`,
	potato: `${NAME}potato`,
	two: `${NAME}twovolumes`
};

let context: BrowserContext;
let page: Page;
test.beforeAll(async ({ browser }) => {
	context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
	page = await context.newPage();
	await signIn(page, credentials().user);
});
test.afterAll(async () => context.close());

test('create the foods used below', async () => {
	await createFood(page, F.flour, [['cup', 125]]);
	await createFood(page, F.rice, [['cup', 185]]);
	await createFood(page, F.egg, [
		['each', 44],
		['large', 50]
	]);
	await createFood(page, F.onion, [
		['each', 110],
		['small', 70]
	]);
	await createFood(page, F.can, [['can', 254]]);
	await createFood(page, F.paste, [['cup', 262]]);
	await createFood(page, F.plain);
	await createFood(page, F.scoop, [['scoop', 32]]);
	await createFood(page, F.potato, [['each', 150]]);
	await createFood(page, F.two, [
		['cup', 200],
		['tsp', 6]
	]);
});

type Case = {
	title: string;
	food: string;
	amount: string;
	unit: string;
	name: string;
	note: string;
	grams: number;
};
const c = (
	title: string,
	food: string,
	amount: string,
	unit: string,
	name: string,
	note: string,
	grams: number
): Case => ({ title, food, amount, unit, name, note, grams });

const CASES: Case[] = [
	c('2 tbsp from a cup of 125 g', F.flour, '2', 'tbsp', 'flour', '', 15.6),
	c('1 tsp from a cup of 125 g', F.flour, '1', 'tsp', 'flour', '', 2.6),
	c('100 ml from a cup of 125 g', F.flour, '100', 'ml', 'flour', '', 52.8),
	c('1 lb weight unit', F.plain, '1', 'lb', 'ground turkey', '', 453.6),
	c('2 cup of 185 g', F.rice, '2', 'cup', 'rice', '', 370),
	c('200 g rice', F.rice, '200', 'g', 'rice', '', 200),
	c('2 onions use each', F.onion, '2', '', 'onions', '', 220),
	c('2 cans, 15 oz drained', F.can, '2', 'cans', 'beans', '15 oz, drained', 850.5),
	c('1 can, note 15 oz, no can unit', F.plain, '1', 'can', 'beans', '15 oz', 425.2),
	c('tbsp with a 6 oz can note', F.paste, '3', 'tbsp', 'tomato paste', '6 oz can', 49.1),
	c('large in name', F.egg, '2', '', 'large eggs', '', 100),
	c('no size uses each', F.egg, '2', '', 'eggs', '', 88),
	c('large as the whole note', F.egg, '2', '', 'eggs', 'large', 100),
	c('small dice is not a size', F.onion, '1', '', 'onion', 'small dice', 110),
	c('2 small onions', F.onion, '2', '', 'small onions', '', 140),
	c('cut into 2 oz pieces', F.onion, '2', '', 'onion', 'cut into 2 oz pieces', 220),
	c('2 scoop of 32 g', F.scoop, '2', 'scoop', 'protein powder', '', 64),
	c('whole-amount weight', F.potato, '3', '', 'potatoes', '1 lb', 453.6),
	c('weight marked each', F.potato, '3', '', 'potatoes', '8 oz each', 680.4),
	c('packages count per item', F.plain, '2', 'packages', 'tofu', '14 oz', 793.8),
	c('closest volume is tsp', F.two, '1', 'tbsp', 'syrup', '', 18)
];

let recipeUrl = '';
test('each amount counts the expected grams, on the form and once saved', async () => {
	await open(page, '/recipes/new');
	await page.getByLabel('Title').fill(`${NAME}conversions`);
	await page.getByLabel('Servings').fill('1');
	for (const [i, k] of CASES.entries()) {
		await fillRow(page, i + 1, k);
		await linkFood(page, i + 1, k.food);
	}
	await shot(page, 'nutrition-conversions-new-form');
	for (const [i, k] of CASES.entries()) {
		const got = await shownGrams(page, i + 1);
		console.log(`NOTE ${k.title}: expected ${k.grams} shown ${got}`);
		expect.soft(await gramsField(page, i + 1).count(), `${k.title}: grams field`).toBe(0);
		expect.soft(Math.abs((got ?? -999) - k.grams), `${k.title}: shown ${got}`).toBeLessThan(0.6);
		await row(page, i + 1).screenshot({
			path: `${process.env.QA_SCREENSHOTS ?? 'test-results'}/nutrition-row-${String(i + 1).padStart(2, '0')}.png`
		});
	}
	await saveRecipe(page);
	recipeUrl = new URL(page.url()).pathname;
	const total = Math.round(CASES.reduce((s, k) => s + k.grams, 0));
	const text = await perServingKcal(page);
	console.log(`NOTE conversions saved total expected ${total}: ${text.slice(0, 120)}`);
	await shot(page, 'nutrition-conversions-recipe-page');
	const kcal = Number(/Calories\s*([\d,]+)/i.exec(text)?.[1].replace(',', ''));
	expect(Math.abs(kcal - total)).toBeLessThanOrEqual(1);
});

test('the edit form shows the weights again', async () => {
	await open(page, `${recipeUrl}/edit`);
	await expect(row(page, 1).locator('[data-converted]')).toBeVisible();
	for (const [i, k] of CASES.entries()) {
		const got = await shownGrams(page, i + 1);
		expect.soft(Math.abs((got ?? -999) - k.grams), `${k.title}: shown ${got}`).toBeLessThan(0.6);
	}
	await shot(page, 'recipes-weights-shown-when-editing');
});

test('pasted lines: 2 (6 oz) salmon fillets, 2 large eggs, can sizes', async () => {
	await open(page, '/recipes/new');
	await page.getByLabel('Title').fill(`${NAME}pasted`);
	await page.getByLabel('Servings').fill('1');
	await page
		.getByLabel('Paste ingredient lines')
		.fill(
			[
				'2 (6 oz) salmon fillets',
				'2 large eggs',
				'1 can (15 oz) black beans',
				'3 tbsp tomato paste (6 oz can)'
			].join('\n')
		);
	await page.getByRole('button', { name: 'Add lines' }).click();
	await expect(row(page, 1).locator('input[name="ingredientNote"]')).toHaveValue('6 oz each');
	await linkFood(page, 1, F.plain);
	await linkFood(page, 2, F.egg);
	await linkFood(page, 3, F.plain);
	await linkFood(page, 4, F.paste);
	const got = [];
	for (let n = 1; n <= 4; n++) got.push(await shownGrams(page, n));
	console.log(`NOTE pasted rows grams: ${JSON.stringify(got)}`);
	await shot(page, 'nutrition-weight-of-each-item');
	for (const [i, want] of [340.2, 100, 425.2, 49.1].entries())
		expect.soft(Math.abs((got[i] ?? -999) - want), `row ${i + 1}: ${got[i]}`).toBeLessThan(0.6);
	await saveRecipe(page);
	expect(await perServingKcal(page)).toMatch(/Calories\s*91[45]\b/i);
});

test('weight asked for, invalid weight, entered grams, and typed grams beat a written weight', async () => {
	await open(page, '/recipes/new');
	await page.getByLabel('Title').fill(`${NAME}grams`);
	await page.getByLabel('Servings').fill('1');
	await fillRow(page, 1, { amount: '1', unit: 'bunch', name: 'cilantro' });
	await linkFood(page, 1, F.plain);
	await fillRow(page, 2, { amount: '1', unit: 'can', name: 'beans' });
	await linkFood(page, 2, F.plain);
	await expect(gramsField(page, 1)).toBeVisible();
	await expect(row(page, 1)).toContainText('adds no nutrition until you enter a weight');
	await shot(page, 'recipes-weight-asked-for');

	await gramsField(page, 1).fill('-5');
	await page.getByRole('button', { name: 'Save recipe' }).click();
	await expect(row(page, 1)).toContainText(/more than 0/i);
	await expect(page).toHaveURL(/\/recipes\/new/);
	await shot(page, 'recipes-invalid-weight');

	await gramsField(page, 1).fill('60');
	await gramsField(page, 2).fill('70');
	await saveRecipe(page);
	const url = new URL(page.url()).pathname;
	expect(await perServingKcal(page)).toMatch(/Calories\s*130\b/i);
	await shot(page, 'nutrition-grams-entered-on-the-row');

	// Now the note states a weight: the grams the user typed must still win.
	await open(page, `${url}/edit`);
	await row(page, 2).locator('input[name="ingredientNote"]').fill('15 oz');
	await expect(gramsField(page, 2)).toHaveValue('70');
	await shot(page, 'nutrition-typed-grams-win-edit');
	await saveRecipe(page, 'Save changes');
	const after = await perServingKcal(page);
	await shot(page, 'nutrition-typed-grams-win');
	expect(after).toMatch(/Calories\s*130\b/i);
	await open(page, `${url}/edit`);
	await expect(gramsField(page, 2)).toHaveValue('70');

	// Emptying the field falls back to the written weight: 60 + 425.2.
	await gramsField(page, 2).fill('');
	await saveRecipe(page, 'Save changes');
	expect(await perServingKcal(page)).toMatch(/Calories\s*485\b/i);
	await shot(page, 'recipes-weight-not-asked-when-note-states-it');
});

test('a real USDA cup food converts tbsp, matching its own page', async () => {
	const res = await page.request.get('/plan/foods?q=wheat flour white all-purpose');
	const { foods } = (await res.json()) as {
		foods: { id: string; name: string; own: boolean; units: string[] }[];
	};
	const flour = foods.find((f) => !f.own && f.units.includes('cup'))!;
	await open(page, `/foods/${flour.id}`);
	const units = await page.locator('[data-units] li').allTextContents();
	console.log(`NOTE USDA ${flour.name}: page units ${units.join('; ')} choices ${flour.units}`);
	await shot(page, 'foods-usda-cup-food-page');
	const cup = Number(/1 cup = ([\d.]+) g/.exec(units.join('\n'))![1]);
	expect(flour.units).toEqual(expect.arrayContaining(['g', 'cup', 'tsp', 'tbsp', 'ml']));
	await open(page, '/recipes/new');
	await fillRow(page, 1, { amount: '4', unit: 'tbsp', name: 'flour' });
	await linkFood(page, 1, flour.name);
	const got = await shownGrams(page, 1);
	console.log(`NOTE 4 tbsp expected ${cup / 4} shown ${got}`);
	await shot(page, 'foods-usda-tbsp-on-row');
	expect(Math.abs(got! - cup / 4)).toBeLessThan(0.6);
});
