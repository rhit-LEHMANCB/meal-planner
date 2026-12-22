// PAID: one AI import. A generated front (ingredient list) plus the real back of a card.
// Needs QA_AI_IMPORTS=1 and QA_CARD_BACK=<path to the back photo>; the photo is not in the repo.
import { expect, test } from '@playwright/test';
import { aiLeft } from '../ai-recipe-import/support';
import { CARD, hasCard, notices, previewText, readyCounter, submitOnce } from './paid';
import { credentials, open, reviewRows, shot, signIn } from './support';

test.skip(!process.env.QA_AI_IMPORTS || !hasCard(), 'Spends one AI import and needs QA_CARD_BACK.');
test.setTimeout(240_000);

test('front and back of a card are read as one recipe with one AI import', async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 1000 });
	await page.setContent(`<div id="c" style="width:800px;padding:32px;font:26px/1.5 Arial;background:#fff;color:#000">
	<h1>Turkey Enchiladas</h1><p>2 servings. 35 minutes.</p><h2>Ingredients for 2 servings</h2><ul>
	<li>10 oz ground turkey</li><li>6 flour tortillas</li><li>1 green pepper</li><li>2 scallions</li>
	<li>4 oz green salsa</li><li>1/2 cup Mexican cheese blend</li><li>4 tbsp sour cream</li>
	<li>1 tsp hot sauce</li><li>1 tbsp Southwest spice blend</li></ul></div>`);
	const front = await page.locator('#c').screenshot();

	await signIn(page, credentials().user);
	const left = await readyCounter(page);
	await open(page, '/recipes/import?source=photo');
	const input = page.getByLabel('Photos of the recipe');
	const list = page.getByRole('list', { name: 'Chosen photos' }).getByRole('listitem');
	await input.setInputFiles({ name: 'qa-front.png', mimeType: 'image/png', buffer: front });
	await expect(list).toHaveCount(1);
	await input.setInputFiles(CARD);
	await expect(list).toHaveCount(2);
	await expect(page.getByRole('button', { name: 'Import photos' })).toBeEnabled({
		timeout: 30_000
	});
	await submitOnce(page, 'Import photos');
	await shot(page, 'recipe-import-front-and-back-of-a-card');

	const rows = await reviewRows(page);
	const steps = (await page.locator('#steps').inputValue()).split('\n').filter(Boolean).length;
	console.log(
		`NOTE front+back title='${await page.getByLabel('Title').inputValue()}' servings='${await page.getByLabel('Servings').inputValue()}' steps=${steps}`
	);
	console.log(`NOTE rows ${JSON.stringify(rows)}`);
	console.log(`NOTE notices ${await notices(page)}`);
	console.log(`NOTE preview ${await previewText(page)}`);
	await expect(page.getByRole('region', { name: 'Imported recipe' })).toHaveCount(1);
	expect(rows.find((r) => /turkey/i.test(r.name))).toMatchObject({ amount: '10', unit: 'oz' });
	expect(rows.find((r) => /sour cream/i.test(r.name))).toMatchObject({ amount: '4', unit: 'tbsp' });
	expect(steps).toBeGreaterThanOrEqual(5);
	await expect(page.locator('[data-amounts-missing]')).toHaveCount(0);
	expect(await aiLeft(page)).toBe(left - 1);
});
