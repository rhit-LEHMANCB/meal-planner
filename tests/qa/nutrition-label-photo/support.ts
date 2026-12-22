import type { Page } from '@playwright/test';
import { open } from '../helpers';
export {
	test,
	expect,
	dialog,
	openAdd,
	searchFood,
	BASE,
	creds
} from '../weekly-plan-leftovers/support';

export const QA = 'openspec/changes/nutrition-label-photo/qa';
export const PREFIX = 'qa-nlp-';

/** Full-page JPEG screenshot with any email masked. */
export const shot = async (page: Page, name: string) => {
	await page.evaluate(() => {
		const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
		for (let n = walker.nextNode(); n; n = walker.nextNode())
			if (n.nodeValue && /\S+@\S+/.test(n.nodeValue))
				n.nodeValue = n.nodeValue.replace(/\S+@\S+/g, 'qa-user@example.test');
	});
	await page.screenshot({
		path: `${QA}/screenshots/${name}.jpg`,
		fullPage: true,
		type: 'jpeg',
		quality: 55,
		scale: 'css'
	});
};

export const field = (page: Page, name: string) => page.locator(`input[name="${name}"]`).first();

/** Every value of the Add food form, as the browser holds it. */
export const formValues = (page: Page) =>
	page.evaluate(() => {
		const form = [...document.querySelectorAll('form')].find((f) =>
			f.querySelector('[name="servingGrams"]')
		)!;
		const out: Record<string, string | string[]> = {};
		for (const [k, v] of new FormData(form)) {
			if (k === 'unitName' || k === 'unitGrams') ((out[k] ??= []) as string[]).push(String(v));
			else out[k] = String(v);
		}
		out.extrasOpen = String(form.querySelector('details')!.open);
		return out;
	});

export const ownFoodLinks = async (page: Page, q = PREFIX) => {
	await open(page, `/foods?q=${encodeURIComponent(q)}`);
	return page.locator(`a[href*="/foods/"]`).filter({ hasText: PREFIX });
};

export const deleteOwnFoods = async (page: Page, q = PREFIX) => {
	for (let guard = 0; guard < 30; guard++) {
		const links = await ownFoodLinks(page, q);
		if ((await links.count()) === 0) return;
		await links.first().click();
		await page.getByRole('button', { name: 'Delete', exact: true }).click();
		await page.getByRole('button', { name: 'Delete food' }).click();
		await page.waitForURL(/\/foods(\?.*)?$/);
	}
};
