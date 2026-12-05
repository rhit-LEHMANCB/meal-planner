import type { Page } from '@playwright/test';
import { open } from '../helpers';
export {
	test,
	expect,
	dialog,
	openAdd,
	searchFood,
	searchFoodsApi,
	BASE,
	creds
} from '../weekly-plan-leftovers/support';

export const SHOTS = 'openspec/changes/food-search-plain-foods/qa/screenshots';
export const OWN = 'qa-fsp-Salt flakes';
export const WEEK = '2031-09-01'; // a Monday far in the future; nothing is added to it

/** Screenshot with the signed-in email masked. */
export const shot = async (page: Page, capability: string, slug: string) => {
	await page.evaluate(() => {
		const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
		for (let n = walker.nextNode(); n; n = walker.nextNode())
			if (n.nodeValue && /\S+@\S+/.test(n.nodeValue))
				n.nodeValue = n.nodeValue.replace(/\S+@\S+/g, 'qa-user@example.test');
	});
	await page.screenshot({ path: `${SHOTS}/${capability}-${slug}.png`, fullPage: false });
};

export const createOwnFood = async (page: Page, name: string) => {
	await open(page, '/foods/new');
	await page.getByLabel('Name', { exact: true }).fill(name);
	await page.getByRole('radio', { name: 'Per 100 g' }).check();
	await page.getByLabel('Calories (kcal)', { exact: true }).fill('0');
	await page.getByLabel('Protein (g)', { exact: true }).fill('0');
	await page.getByLabel('Total carbohydrate (g)', { exact: true }).fill('0');
	await page.getByLabel('Total fat (g)', { exact: true }).fill('0');
	await page.getByRole('button', { name: 'Save food' }).click();
	await page.waitForURL(/\/foods\/[^/]+$/);
	await page.getByRole('heading', { name }).waitFor();
};

/** Deletes every own food whose name starts with qa-fsp-. */
export const deleteOwnFoods = async (page: Page) => {
	for (let guard = 0; guard < 10; guard++) {
		await open(page, '/foods?q=qa-fsp');
		const link = page.getByRole('link', { name: /qa-fsp-/ }).first();
		if (!(await link.isVisible().catch(() => false))) return;
		await link.click();
		await page.getByRole('button', { name: 'Delete', exact: true }).click();
		await page.getByRole('button', { name: 'Delete food' }).click();
		await page.waitForURL(/\/foods(\?.*)?$/);
	}
};
