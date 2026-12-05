// QA for the recipes capability (ingredient food suggestions) of food-search-plain-foods.
// Run this folder with --workers=1: foods.spec.ts creates the own food "qa-fsp-Salt flakes",
// which (correctly) becomes the suggestion for "kosher salt" while it exists.
import type { Page } from '@playwright/test';
import { deleteQaRecipes, open } from '../helpers';
import { expect, shot, test } from './support';

const CAP = 'recipes';
test.describe.configure({ mode: 'serial' });
const TITLE = 'qa-fsp-recipe';

/** Fills ingredient rows by name (one row per name) and waits for the suggestion requests to settle. */
const fillRows = async (page: Page, rows: string[]) => {
	for (let i = 0; i < rows.length; i++) {
		if ((await page.getByLabel(/^Name, row \d+$/).count()) <= i)
			await page.getByRole('button', { name: 'Add ingredient' }).click();
		const input = page.getByLabel(`Name, row ${i + 1}`);
		await input.fill(rows[i]);
		await input.blur();
	}
	await page.waitForLoadState('networkidle');
};

const suggested = async (page: Page, n: number) => {
	const strip = page.locator('[data-food="suggested"]').filter({
		has: page.getByRole('button', { name: `Use suggested food, row ${n}` })
	});
	await page.waitForTimeout(100);
	return strip;
};

test('setup', async ({ page }) => {
	await deleteQaRecipes(page);
});

test('Plain food suggested', async ({ page }) => {
	await open(page, '/recipes/new');
	await page.getByLabel('Title').fill(TITLE);
	await fillRows(page, ['medium ripe avocados', '200 g spaghetti', 'kosher salt']);
	const want = ['Avocados, raw, all commercial varieties', 'Pasta, dry, enriched', 'Salt, table'];
	for (let i = 0; i < want.length; i++) {
		const strip = await suggested(page, i + 1);
		await expect(strip).toContainText(want[i]);
		await expect(strip).toContainText('Suggested');
	}
	await shot(page, CAP, 'plain-food-suggested');
});

test('Fewer words', async ({ page }) => {
	await open(page, '/recipes/new');
	await fillRows(page, ['italian parsley']);
	await expect(await suggested(page, 1)).toContainText('Parsley, fresh');
	await shot(page, CAP, 'fewer-words');
});

test('Weak partial match not suggested', async ({ page }) => {
	await open(page, '/recipes/new');
	await fillRows(page, ['vanilla bean paste']);
	await page.waitForTimeout(1500);
	await expect(page.locator('[data-food="suggested"]')).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'Match food, row 1' }).first()).toBeVisible();
	await shot(page, CAP, 'weak-partial-match-not-suggested');
});

test('No suggestion found', async ({ page }) => {
	await open(page, '/recipes/new');
	await fillRows(page, ['qa-fsp-zzqx wibble']);
	await page.waitForTimeout(1500);
	await expect(page.locator('[data-food="suggested"]')).toHaveCount(0);
	const match = page.getByRole('button', { name: 'Match food, row 1' }).first();
	await expect(match).toBeVisible();
	await match.click();
	await page.getByLabel('Find a food for row 1').fill('qa-fsp-zzqx wibble');
	await page.getByRole('button', { name: 'Search', exact: true }).click();
	await expect(page.getByText('No foods match.')).toBeVisible();
	await shot(page, CAP, 'no-suggestion-found');
});

test('Accept a suggestion and Ignored suggestion is not saved', async ({ page }) => {
	await open(page, '/recipes/new');
	await page.getByLabel('Title').fill(TITLE);
	await page.getByLabel('Servings').fill('2');
	await fillRows(page, ['kosher salt', 'medium ripe avocados']);
	await expect(await suggested(page, 1)).toContainText('Salt, table');
	await expect(await suggested(page, 2)).toContainText('Avocados, raw');
	await page.getByRole('button', { name: 'Use suggested food, row 1' }).click();
	await expect(page.locator('[data-food="linked"]')).toContainText('Salt, table');
	await shot(page, CAP, 'accept-a-suggestion-before-save');
	await page.getByRole('button', { name: 'Save recipe' }).click();
	await expect(page.getByRole('heading', { name: TITLE })).toBeVisible();
	await shot(page, CAP, 'ignored-suggestion-is-not-saved');
	// Reopen the edit form: the accepted row is linked, the ignored one is not.
	await page.getByRole('link', { name: 'Edit' }).click();
	await page.locator('html[data-hydrated="true"]').waitFor();
	await expect(page.locator('[data-food="linked"]')).toContainText('Salt, table');
	await expect(page.locator('[data-food="linked"]')).toHaveCount(1);
	await shot(page, CAP, 'accept-a-suggestion-after-save');
});

test('cleanup: delete the QA recipe', async ({ page }) => {
	await deleteQaRecipes(page);
	await open(page, '/recipes?q=qa-');
	await expect(page.getByRole('link', { name: /^qa-/ })).toHaveCount(0);
});
