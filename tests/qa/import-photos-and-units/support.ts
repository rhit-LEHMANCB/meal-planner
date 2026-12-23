// Helpers for the import-photos-and-units QA specs.
import { mkdirSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';
import { credentials, deleteQaRecipes, open, signIn } from '../helpers';
import { fillRow } from '../ai-recipe-import/support';

export { credentials, open, signIn, fillRow };

export const SHOTS =
	process.env.QA_SCREENSHOTS ?? 'test-results/qa-screenshots/import-photos-and-units';
mkdirSync(SHOTS, { recursive: true });

export const PREFIX = 'qa-ipu-';
/** Starts every name a worker creates, so leftovers of an earlier run never match. */
export const NAME = `${PREFIX}${Date.now().toString(36)}-`;

export const shot = async (page: Page, name: string, full = true) => {
	const c = credentials();
	await page.screenshot({
		path: `${SHOTS}/${name}.png`,
		fullPage: full,
		mask: [page.getByText(c.user.email), page.getByText(c.other.email)]
	});
};

export const createFood = async (
	page: Page,
	name: string,
	units: [string, number][] = [],
	kcal = 100
) => {
	await open(page, '/foods/new');
	await page.getByLabel('Name', { exact: true }).fill(name);
	await page.getByRole('radio', { name: 'Per 100 g' }).check();
	await page.getByLabel('Calories (kcal)', { exact: true }).fill(String(kcal));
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

export const row = (page: Page, n: number) => page.locator(`li[data-row="${n}"]`);

/** Links ingredient row n to the food with exactly this name, through the row's food search. */
export const linkFood = async (page: Page, n: number, food: string) => {
	const li = row(page, n);
	await li.getByRole('button', { name: new RegExp(`^(Match|Change) food, row ${n}$`) }).click();
	await li.getByLabel(`Find a food for row ${n}`).fill(food);
	await li.getByRole('button', { name: 'Search', exact: true }).click();
	await li
		.getByRole('list', { name: `Foods for row ${n}` })
		.getByRole('button', {
			name: new RegExp(`^\\s*${food.replace(/[()]/g, '\\$&')}(\\s+Yours)?\\s*$`)
		})
		.click();
	await expect(li.locator('[data-food="linked"]')).toContainText(food);
};

/** The grams a linked row shows it counts as ("= 15.6 g"), or null when it shows a grams field. */
export const shownGrams = async (page: Page, n: number): Promise<number | null> => {
	const el = row(page, n).locator('[data-converted]');
	if (!(await el.count())) return null;
	return Number(((await el.textContent()) ?? '').replace(/[=g,\s]/g, ''));
};

export const gramsField = (page: Page, n: number) =>
	row(page, n).locator('input[name="ingredientGrams"]:not([type="hidden"])');

export const perServingKcal = async (page: Page): Promise<string> =>
	(await page.locator('[data-nutrition="per-serving"]').innerText()).replace(/\s+/g, ' ');

export const saveRecipe = async (page: Page, button = 'Save recipe') => {
	await page.getByRole('button', { name: button }).click();
	await page.waitForURL(/\/recipes\/(?!new|import)[^/]+$/);
	await page.locator('html[data-hydrated="true"]').waitFor();
};

export { deleteQaRecipes };

/** Everything the review shows about each ingredient row. */
export const reviewRows = (page: Page) =>
	page.locator('li[data-row]').evaluateAll((lis) =>
		lis
			.map((li) => {
				const v = (n: string) =>
					(li.querySelector(`input[name="${n}"]`) as HTMLInputElement | null)?.value ?? '';
				const field = li.querySelector('input[name="ingredientGrams"]:not([type="hidden"])');
				return {
					n: Number(li.getAttribute('data-row')),
					amount: v('ingredientAmount'),
					unit: v('ingredientUnit'),
					name: v('ingredientName'),
					note: v('ingredientNote'),
					foodId: v('ingredientFoodId'),
					food: v('ingredientFoodName'),
					converted: li.querySelector('[data-converted]')?.textContent?.trim() ?? null,
					grams: field ? (field as HTMLInputElement).value : null,
					gramsLabel: field
						? (li.querySelector('label[for^="grams-"]')?.textContent ?? '').trim()
						: null
				};
			})
			.filter((r) => r.name)
	);

/** Calories per 100 g and units, read from the food's own page (shared foods are per 100 g). */
export const foodFacts = async (page: Page, id: string) => {
	const p = await page.context().newPage();
	await open(p, `/foods/${id}`);
	const units = await p.locator('[data-units] li').allTextContents();
	const main = (await p.locator('main').innerText()).replace(/\s+/g, ' ');
	await p.close();
	return {
		units: units.map((u) => u.trim()),
		per100: /Values are per 100 g/.test(main),
		kcal: Number(/Calories\s*([\d,]+)/i.exec(main)?.[1].replace(',', ''))
	};
};
