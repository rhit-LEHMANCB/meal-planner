// AI weight estimates through "Match with AI" on the edit form: no AI import is used (matching has
// its own daily cap).
import { expect, test } from '@playwright/test';
import {
	credentials,
	fillRow,
	gramsField,
	NAME,
	open,
	perServingKcal,
	reviewRows,
	row,
	saveRecipe,
	shot,
	signIn
} from './support';

// Matching calls the paid API too, so a plain `npm run test:qa` skips it.
test.skip(!process.env.QA_AI_IMPORTS, 'Calls the paid API; set QA_AI_IMPORTS=1 to run.');
test.setTimeout(150_000);

test("estimates only where an amount does not convert, and editing one makes it the user's", async ({
	page
}) => {
	await page.setViewportSize({ width: 1440, height: 1000 });
	await signIn(page, credentials().user);
	await open(page, '/recipes/new');
	await page.getByLabel('Title').fill(`${NAME}estimates`);
	await page.getByLabel('Servings').fill('1');
	await fillRow(page, 1, { amount: '1', unit: 'bunch', name: 'cilantro' });
	await fillRow(page, 2, { name: 'salt', note: 'to taste' });
	await fillRow(page, 3, { amount: '200', unit: 'g', name: 'white rice' });
	await saveRecipe(page);
	const url = new URL(page.url()).pathname;
	await open(page, `${url}/edit`);
	await page.getByRole('button', { name: 'Match with AI' }).click();
	await expect(page.getByText(/Matched \d rows?\./)).toBeVisible({ timeout: 90_000 });
	const rows = await reviewRows(page);
	console.log(`NOTE matched ${JSON.stringify(rows)}`);
	await shot(page, 'recipe-import-unconvertible-amount-estimated');
	expect.soft(rows[0].gramsLabel).toBe('AI estimate (g)');
	expect.soft(rows[1].gramsLabel).toBe('AI estimate (g)');
	expect.soft(rows[2].gramsLabel).toBeNull();
	expect.soft(rows[2].converted).toBe('= 200 g');
	await saveRecipe(page, 'Save changes');
	await expect(page.locator('[data-nutrition="estimated"]')).toContainText('2 AI-estimated');
	await open(page, `${url}/edit`);
	await expect(row(page, 1)).toContainText('AI estimate');
	await gramsField(page, 1).fill('50');
	await saveRecipe(page, 'Save changes');
	await expect(page.locator('[data-nutrition="estimated"]')).toContainText('1 AI-estimated');
	console.log(`NOTE saved ${(await perServingKcal(page)).slice(0, 80)}`);
	await open(page, `${url}/edit`);
	await expect(gramsField(page, 1)).toHaveValue('50');
	await expect(row(page, 1)).toContainText('About how many grams?');
	await expect(row(page, 1)).not.toContainText('AI estimate');
	await shot(page, 'recipe-import-editing-an-estimate');
});
