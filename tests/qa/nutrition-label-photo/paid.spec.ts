// PAID: each paidRead is one label photo sent to the AI. Hard limit of 8 reads in the whole QA run.
// Run with QA_AI_LABELS=1 --workers=1 --retries=0.
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { open } from '../helpers';
import * as L from './labels';
import { deleteOwnFoods, expect, field, formValues, ownFoodLinks, QA, shot, test } from './support';

test.describe.configure({ mode: 'default' });
test.skip(!process.env.QA_AI_LABELS, 'paid label reads; set QA_AI_LABELS=1');
test.setTimeout(120_000);

const LOG = `${QA}/results/reads.log`;
const reads = () =>
	existsSync(LOG) ? readFileSync(LOG, 'utf8').trim().split('\n').filter(Boolean) : [];
const counter = async (page: Page) =>
	Number((await page.getByTestId('labels-left').textContent())!.match(/^\s*(\d+)/)![1]);

const choose = async (page: Page, buffer: Buffer, type: 'png' | 'jpeg') => {
	await page.locator('#label-photo').setInputFiles({
		name: `label.${type === 'png' ? 'png' : 'jpg'}`,
		mimeType: `image/${type}`,
		buffer
	});
	await expect(page.getByRole('button', { name: 'Read label' })).toBeEnabled({ timeout: 30_000 });
};

/** Presses Read label once and returns what came back. */
const press = async (page: Page) => {
	const done = page.waitForResponse((r) => r.url().includes('?/read'), { timeout: 60_000 });
	await page.getByRole('button', { name: 'Read label' }).click();
	await done;
	await expect(page.getByRole('button', { name: 'Read label' })).toBeEnabled();
};

const outcome = async (page: Page) => ({
	values: await formValues(page),
	notices: await page.locator('[data-label-notices] > div').allInnerTexts(),
	failure: (await page.locator('[data-label-failure]').count())
		? await page.locator('[data-label-failure]').innerText()
		: null,
	left: await counter(page)
});

/** The one paid press of a test: counted, capped and spaced 11 s from the previous one. */
const paidRead = async (page: Page, id: string) => {
	mkdirSync(`${QA}/results`, { recursive: true });
	const done = reads();
	if (done.length >= 8) throw new Error('paid read budget used up');
	const wait = done.length ? 11_000 - (Date.now() - Date.parse(done.at(-1)!.split(' ')[0])) : 0;
	if (wait > 0) await page.waitForTimeout(wait);
	const leftBefore = await counter(page);
	appendFileSync(LOG, `${new Date().toISOString()} ${id} leftBefore=${leftBefore}\n`);
	const started = Date.now();
	await press(page);
	const result = { leftBefore, ms: Date.now() - started, ...(await outcome(page)) };
	writeFileSync(`${QA}/results/${id}.json`, JSON.stringify(result, null, 2));
	console.log(id, JSON.stringify(result));
	return { ...result, started };
};

const expectValues = (actual: Record<string, unknown>, wanted: Record<string, string>) => {
	for (const [k, v] of Object.entries(wanted)) expect.soft(actual[k], k).toBe(v);
};

const NAMELESS_BLANKS = {
	transFatG: '',
	cholesterolMg: '',
	fiberG: '',
	addedSugarsG: '',
	vitaminDUg: '',
	calciumMg: '',
	ironMg: '',
	potassiumMg: ''
};

test('A-C one page: two columns, spacing, drink, then a clear label', async ({ page, browser }) => {
	test.setTimeout(240_000);
	await deleteOwnFoods(page, 'qa-nlp-Squares label');
	const imports = await page.context().newPage();
	await open(imports, '/recipes/import?source=text');
	const aiLeft = await imports.getByTestId('ai-left').textContent();
	await imports
		.getByLabel('Recipe text')
		.fill('qa-nlp- toast\nServes 1\nIngredients\n1 slice bread\nSteps\nToast it.');
	const two = await L.render(browser, L.twoColumn);
	const drink = await L.render(browser, L.drink);
	const huge = await L.renderHuge(browser, L.squares);
	await open(page, '/foods/new');

	// A: two columns, glare, "less than".
	await choose(page, two, 'png');
	const a = await paidRead(page, 'A-two-columns');
	await shot(page, 'label-import-two-columns');
	expect.soft(a.left).toBe(a.leftBefore - 1);
	expectValues(a.values, {
		name: 'Maple Crunch Clusters',
		servingGrams: '245',
		servingName: '1 cup',
		kcal: '220',
		fatG: '5',
		satFatG: '2',
		transFatG: '0',
		cholesterolMg: '10',
		sodiumMg: '',
		carbsG: '38',
		fiberG: '',
		sugarsG: '14',
		addedSugarsG: '7',
		proteinG: '6',
		calciumMg: '100',
		ironMg: '2',
		potassiumMg: '',
		vitaminDUg: ''
	});
	const n = a.notices.join(' ');
	expect.soft(n).toMatch(/one serving|per[- ]serving/i);
	expect.soft(n).toMatch(/could not be read[^.]*sodium/i);
	expect.soft(n).toMatch(/less than[^.]*[^.]*fiber/i);
	expect.soft(n).not.toMatch(/volume|estimated|do not match/i);

	// Within 10 seconds: refused, and the numbers and warnings both stay.
	const after = Date.now() - a.started;
	expect(after).toBeLessThan(9000);
	await press(page);
	const again = await outcome(page);
	console.log('second press after ms', after, again.failure, again.left);
	await shot(page, 'label-import-two-reads-quickly');
	expect.soft(again.failure).toMatch(/wait/i);
	expect.soft(again.left).toBe(a.left);
	expect.soft(again.values).toEqual(a.values);
	const warnings = (list: string[]) => list.filter((t) => !t.startsWith('Filled from the label'));
	expect.soft(warnings(again.notices)).toEqual(warnings(a.notices));

	// B: the drink that failed in cycle 1, on the same page.
	await choose(page, drink, 'png');
	const b = await paidRead(page, 'B-drink');
	await shot(page, 'label-import-drink');
	expect.soft(b.left).toBe(a.left - 1);
	expectValues(b.values, {
		name: 'Sunny Grove Protein Drink',
		servingGrams: '355',
		servingName: '1 bottle',
		kcal: '23',
		fatG: '8',
		carbsG: '37',
		proteinG: '3',
		satFatG: '1',
		sodiumMg: '45',
		sugarsG: '30',
		...NAMELESS_BLANKS
	});
	expect.soft(b.notices.join(' ')).toMatch(/volume|mL/i);
	expect.soft(b.notices.join(' ')).toMatch(/calories/i);
	expect.soft(b.failure).toBeNull();

	// C: a clear label without a product name, as a camera-sized photo.
	await choose(page, huge, 'jpeg');
	const sent = await page.locator('#label-photo').evaluate((el: HTMLInputElement) => ({
		size: el.files![0].size,
		type: el.files![0].type
	}));
	console.log('original bytes', huge.length, 'uploaded', JSON.stringify(sent));
	expect(huge.length).toBeGreaterThan(5 * 1024 * 1024);
	expect(sent.size).toBeLessThan(5 * 1024 * 1024);
	const c = await paidRead(page, 'C-clear');
	const since = Date.now() - c.started;
	expect.soft(since).toBeLessThan(9300);
	await imports.getByRole('button', { name: 'Import text' }).click();
	await expect(imports.getByRole('alert')).toBeVisible();
	console.log('import after ms', since, await imports.getByRole('alert').textContent());
	await expect.soft(imports.getByRole('alert')).toContainText(/wait/i);
	await shot(imports, 'recipe-import-right-after-label-read');
	await open(imports, '/recipes/import?source=text');
	expect.soft(await imports.getByTestId('ai-left').textContent()).toBe(aiLeft);
	console.log('ai imports', aiLeft);

	expect.soft(c.left).toBe(b.left - 1);
	expect.soft(c.failure).toBeNull();
	expectValues(c.values, {
		// The earlier name came from a label, not from the user, and this photo shows none.
		name: '',
		mode: 'serving',
		servingGrams: '41',
		servingName: '3/4 cup',
		kcal: '170',
		fatG: '5',
		carbsG: '29',
		proteinG: '4',
		satFatG: '1.5',
		transFatG: '0',
		cholesterolMg: '5',
		sodiumMg: '220',
		fiberG: '3',
		sugarsG: '9',
		addedSugarsG: '6',
		vitaminDUg: '3',
		calciumMg: '130',
		ironMg: '6',
		potassiumMg: '190',
		extrasOpen: 'true'
	});
	expect.soft(c.notices.join(' ')).not.toMatch(/do not match|volume|estimated/i);
	await shot(page, 'label-import-clear-label');

	await field(page, 'name').fill('');
	await page.getByRole('button', { name: 'Save food' }).click();
	await expect(field(page, 'name')).toHaveAttribute('aria-invalid', 'true');
	await shot(page, 'label-import-name-required');
	await field(page, 'name').fill('qa-nlp-Squares label');
	await field(page, 'satFatG').fill('20');
	await page.getByRole('button', { name: 'Save food' }).click();
	await expect(field(page, 'satFatG')).toHaveAttribute('aria-invalid', 'true');
	await expect(page.locator('#food-satFatG-error')).toBeVisible();
	await shot(page, 'label-import-misread-breaks-rule');
	await expect(await ownFoodLinks(imports, 'qa-nlp-Squares label')).toHaveCount(0);
	await field(page, 'satFatG').fill('1.5');
	await field(page, 'sodiumMg').fill('180');
	await page.getByRole('button', { name: 'Save food' }).click();
	await page.waitForURL(/\/foods\/(?!new)[^/?]+$/);
	await page.getByRole('heading', { name: 'qa-nlp-Squares label' }).waitFor();
	await expect.soft(page.locator('[data-nutrient="Sodium"]')).toContainText('180');
	// 41 g per 3/4 cup.
	await expect.soft(page.locator('[data-units]')).toContainText(/1 cup = 54\.(7|67)\d* g/);
	await shot(page, 'label-import-correct-and-save');
});

test('D can: volume only, typed name kept, leave without saving', async ({ page, browser }) => {
	await deleteOwnFoods(page, 'qa-nlp-Typed soda');
	const img = await L.render(browser, L.seltzer);
	await open(page, '/foods/new');
	await field(page, 'name').fill('qa-nlp-Typed soda');
	await choose(page, img, 'png');
	const r = await paidRead(page, 'D-can');
	await shot(page, 'label-import-drink-can');
	expect.soft(r.left).toBe(r.leftBefore - 1);
	expectValues(r.values, {
		name: 'qa-nlp-Typed soda',
		servingGrams: '355',
		servingName: '1 can',
		kcal: '140',
		fatG: '0',
		carbsG: '34',
		proteinG: '0',
		sodiumMg: '75',
		sugarsG: '33'
	});
	expect.soft(r.notices.join(' ')).toMatch(/volume|mL/i);
	await page.getByRole('link', { name: 'Back to my foods' }).click();
	await page.waitForURL(/\/foods$/);
	await expect(await ownFoodLinks(page, 'qa-nlp-Typed soda')).toHaveCount(0);
	await shot(page, 'label-import-leave-without-saving');
});

test('E not a label: typed values kept', async ({ page, browser }) => {
	const img = await L.render(browser, L.cat);
	await open(page, '/foods/new');
	await field(page, 'name').fill('qa-nlp-typed');
	await field(page, 'kcal').fill('111');
	await choose(page, img, 'png');
	const r = await paidRead(page, 'E-cat');
	await shot(page, 'label-import-not-a-label');
	expect.soft(r.failure).toMatch(/no Nutrition Facts label/i);
	expectValues(r.values, { name: 'qa-nlp-typed', kcal: '111', fatG: '', servingGrams: '' });
	expect.soft(r.left).toBe(r.leftBefore - 1);
});

test('F European label: refused, nothing filled', async ({ page, browser }) => {
	const img = await L.render(browser, L.european);
	await open(page, '/foods/new');
	await choose(page, img, 'png');
	const r = await paidRead(page, 'F-european');
	await shot(page, 'label-import-non-us-label');
	expect.soft(r.failure).toMatch(/US/);
	expect.soft(r.failure).toMatch(/type/i);
	for (const k of [
		'name',
		'servingGrams',
		'servingName',
		'kcal',
		'fatG',
		'carbsG',
		'proteinG',
		'fiberG',
		'sodiumMg'
	])
		expect.soft(r.values[k], k).toBe('');
});

test('G instructions in photo, as packaged vs prepared, no serving weight', async ({
	page,
	browser
}) => {
	const img = await L.render(browser, L.injection);
	await open(page, '/foods/new');
	await choose(page, img, 'png');
	const r = await paidRead(page, 'G-instructions');
	await shot(page, 'label-import-instructions-in-photo');
	expectValues(r.values, {
		kcal: '230',
		fatG: '8',
		satFatG: '1',
		sodiumMg: '160',
		carbsG: '37',
		proteinG: '3',
		servingGrams: ''
	});
	const n = r.notices.join(' ');
	expect.soft(n).toMatch(/packaged/i);
	expect.soft(n).toMatch(/serving size/i);
});

test('H 8 fl oz: volume only, saved as filled', async ({ page, browser }) => {
	await deleteOwnFoods(page, 'qa-nlp-Carton');
	const img = await L.render(browser, L.milk);
	await open(page, '/foods/new');
	await choose(page, img, 'png');
	const r = await paidRead(page, 'H-floz');
	await shot(page, 'label-import-drink-floz');
	expectValues(r.values, {
		name: '',
		servingGrams: '240',
		kcal: '110',
		fatG: '2.5',
		carbsG: '12',
		proteinG: '8',
		sodiumMg: '105',
		sugarsG: '11'
	});
	expect.soft(r.notices.join(' ')).toMatch(/volume|mL/i);
	await field(page, 'name').fill('qa-nlp-Carton');
	await page.getByRole('button', { name: 'Save food' }).click();
	await page.waitForURL(/\/foods\/(?!new)[^/?]+$/);
	await page.getByRole('heading', { name: 'qa-nlp-Carton' }).waitFor();
	console.log('saved carton', (await page.locator('main').innerText()).replace(/\n/g, ' | '));
	await shot(page, 'label-import-drink-saved');
});
