// Helpers for the My foods QA specs.
import type { Locator, Page } from '@playwright/test';
import {
	BASE,
	expect,
	open,
	openWeek,
	test,
	creds,
	stateFor,
	addDays,
	mondayOf,
	todayUtc,
	dialog,
	openAdd,
	searchFood,
	slot,
	entryIn,
	clearWeeks,
	postAction
} from '../weekly-plan-leftovers/support';
import { startRecipe, saveRecipe, linkRow } from '../nutrition/fixtures';
import { cleanupRecipes } from '../weekly-plan-leftovers/support';

export {
	BASE,
	expect,
	open,
	openWeek,
	test,
	creds,
	stateFor,
	addDays,
	mondayOf,
	todayUtc,
	dialog,
	openAdd,
	searchFood,
	slot,
	entryIn,
	clearWeeks,
	postAction,
	startRecipe,
	saveRecipe,
	linkRow,
	cleanupRecipes
};

export const SHOTS = 'openspec/changes/nutrition-my-foods/qa/screenshots';

/** Screenshot with any email masked. */
export const shot = async (page: Page, capability: string, slug: string, target?: Locator) => {
	await page.evaluate(() => {
		const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
		for (let n = walker.nextNode(); n; n = walker.nextNode())
			if (n.nodeValue && /\S+@\S+/.test(n.nodeValue))
				n.nodeValue = n.nodeValue.replace(/\S+@\S+/g, 'qa-user@example.test');
	});
	const path = `${SHOTS}/${capability}-${slug}.png`;
	if (target) await target.screenshot({ path });
	else await page.screenshot({ path });
};

/** Far-future Mondays (2032), one per scenario group. */
export const W = {
	create: '2032-03-01',
	units: '2032-03-08',
	del: '2032-03-15',
	avg: '2032-03-22',
	logkeep: '2032-03-29',
	edit: '2032-04-05',
	panel: '2032-04-12'
};
export const ALL_WEEKS = Object.values(W);

export interface FoodSpec {
	name: string;
	mode?: 'serving' | 'per100';
	servingGrams?: string;
	servingName?: string;
	kcal: string;
	protein?: string;
	carbs?: string;
	fat?: string;
	/** Extras by label text as in the form, e.g. { 'Sodium (mg)': '300' }. */
	extras?: Record<string, string>;
	units?: { name: string; grams: string }[];
}

/** Fills the full food form inside `scope` (a page or the dialog). */
export const fillFood = async (page: Page, scope: Page | Locator, f: FoodSpec) => {
	const mode = f.mode ?? 'per100';
	// Choose the mode first: switching it after typing wipes Name and Serving name (see 11-form-state).
	await scope
		.getByRole('radio', { name: mode === 'serving' ? /Per serving/ : 'Per 100 g' })
		.check();
	await scope.getByLabel('Name', { exact: true }).fill(f.name);
	if (f.servingGrams !== undefined) await scope.getByLabel('Serving size (g)').fill(f.servingGrams);
	if (f.servingName !== undefined) await scope.getByLabel('Serving name').fill(f.servingName);
	await scope.getByLabel('Calories (kcal)', { exact: true }).fill(f.kcal);
	await scope.getByLabel('Protein (g)', { exact: true }).fill(f.protein ?? '1');
	await scope.getByLabel('Total carbohydrate (g)', { exact: true }).fill(f.carbs ?? '1');
	await scope.getByLabel('Total fat (g)', { exact: true }).fill(f.fat ?? '1');
	if (f.extras && Object.keys(f.extras).length) {
		const details = scope.locator('details').first();
		if (!(await details.evaluate((d) => (d as HTMLDetailsElement).open)))
			await details.locator('summary').click();
		for (const [label, v] of Object.entries(f.extras))
			await scope.getByLabel(label).fill(v);
	}
	const units = f.units ?? [];
	for (let i = 0; i < units.length; i++) {
		if (i > 0) await scope.getByRole('button', { name: 'Add unit' }).click();
		await scope.getByLabel(`Unit name, row ${i + 1}`).fill(units[i].name);
		await scope.getByLabel(`Grams in one unit, row ${i + 1}`).fill(units[i].grams);
	}
};

/** Creates a food on /foods/new and returns its id (from the page URL). */
export const createFoodPage = async (page: Page, f: FoodSpec) => {
	await open(page, '/foods/new');
	await fillFood(page, page, f);
	await page.getByRole('button', { name: 'Save food' }).click();
	await expect(page.getByRole('heading', { level: 1, name: f.name, exact: true })).toBeVisible();
	return new URL(page.url()).pathname.split('/')[2];
};

/** Deletes a food by its page, through the confirmation dialog. */
export const deleteFoodAt = async (page: Page, id: string) => {
	await open(page, `/foods/${id}`);
	await page.getByRole('button', { name: 'Delete', exact: true }).click();
	await page.getByRole('button', { name: 'Delete food' }).click();
	await expect(page).toHaveURL(/\/foods$/);
};

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Deletes every food of this account whose name starts with a prefix. Returns the count. */
export const deleteFoodsByPrefix = async (page: Page, prefix: string) => {
	let n = 0;
	for (let guard = 0; guard < 40; guard++) {
		await open(page, `/foods?q=${encodeURIComponent(prefix)}`);
		const link = page
			.locator('ul.card a')
			.filter({ hasText: new RegExp(`^\\s*${escapeRe(prefix)}`) })
			.first();
		if (!(await link.isVisible().catch(() => false))) return n;
		await link.click();
		await page.locator('html[data-hydrated="true"]').waitFor();
		await page.getByRole('button', { name: 'Delete', exact: true }).click();
		await page.getByRole('button', { name: 'Delete food' }).click();
		await expect(page).toHaveURL(/\/foods$/);
		n++;
	}
	return n;
};

/** Food id by exact name from the user's own foods (via the app's own search endpoint). */
export const foodId = async (page: Page, name: string) => {
	const res = await page.request.get(`${BASE}/plan/foods?q=${encodeURIComponent(name)}`);
	const found = ((await res.json()) as { foods: { id: string; name: string; own: boolean }[] }).foods.find(
		(f) => f.name === name
	);
	return found?.id ?? null;
};

export const logFoodOn = async (
	page: Page,
	week: string,
	date: string,
	name: string,
	amount: string,
	unit = 'g'
) => {
	await open(page, `/nutrition?week=${week}`);
	await page.getByRole('radio', { name: 'Food' }).check();
	const search = page.locator('#log-food-search');
	await search.fill(name);
	await search.press('Enter');
	await page
		.getByRole('list', { name: 'Foods found' })
		.getByRole('button')
		.filter({ hasText: name })
		.first()
		.click();
	await page.locator('#log-amount').fill(amount);
	await page.locator('#log-unit').selectOption(unit);
	await page.locator('#log-date').selectOption(date);
	await page.getByRole('button', { name: 'Log it' }).click();
	await expect(page.getByRole('status').filter({ hasText: 'Logged.' })).toBeVisible();
};

export const fact = (page: Page, label: string) =>
	page.locator('[data-facts-panel]').first().locator(`[data-nutrient="${label}"]`);

/** Deletes the QA log entries (qa- foods and recipes) of the given weeks, tolerant of list re-renders. */
export const clearLogs = async (page: Page, weeks: string[]) => {
	for (const week of weeks) {
		await open(page, `/nutrition?week=${week}`);
		for (let guard = 0; guard < 40; guard++) {
			const del = page.getByRole('button', { name: /^Delete qa-/ }).first();
			if (!(await del.isVisible().catch(() => false))) break;
			await del.click({ timeout: 5000 }).catch(() => {});
			await page.waitForLoadState('networkidle');
			await page.waitForTimeout(700);
		}
	}
};
