// Free checks: nothing here may reach the AI.
import { randomBytes } from 'node:crypto';
import type { Page } from '@playwright/test';
import { open } from '../helpers';
import {
	BASE,
	deleteOwnFoods,
	dialog,
	expect,
	field,
	formValues,
	openAdd,
	ownFoodLinks,
	searchFood,
	shot,
	test
} from './support';

test.describe.configure({ mode: 'parallel' });

const WEEK = '2031-10-06';
const counter = (page: Page) => page.getByTestId('labels-left').textContent();
const read = (page: Page) => page.getByRole('button', { name: 'Read label' });
const save = async (page: Page) => {
	await page.getByRole('button', { name: 'Save food' }).click();
};

const fill = async (page: Page, v: Record<string, string>) => {
	if (v.satFatG || v.sugarsG || v.sodiumMg) {
		const details = page.locator('main details').first();
		if (!(await details.getAttribute('open').then((a) => a !== null)))
			await details.locator('summary').click();
	}
	for (const [k, val] of Object.entries(v)) await field(page, k).fill(val);
};
const core = { kcal: '230', fatG: '8', carbsG: '37', proteinG: '3' };

const create = async (page: Page, v: Record<string, string>) => {
	await open(page, '/foods/new');
	await fill(page, v);
	await save(page);
	await page.waitForURL(/\/foods\/(?!new)[^/?]+$/);
	await page.getByRole('heading', { name: v.name }).waitFor();
	return new URL(page.url()).pathname;
};

test('add page offers the photo panel with the counter', async ({ page }) => {
	await open(page, '/foods/new');
	await expect(page.getByRole('heading', { name: 'Fill from a label photo' })).toBeVisible();
	await expect(page.getByTestId('labels-left')).toContainText(/\d+ of 20 label reads left today/);
	await expect(page.locator('input[type="file"]')).toHaveAttribute(
		'accept',
		'image/jpeg,image/png,image/webp'
	);
	await shot(page, 'label-import-add-page');
});

test('signed out', async ({ browser }) => {
	const context = await browser.newContext({ baseURL: BASE });
	const page = await context.newPage();
	await page.goto('/foods/new');
	await expect(page).toHaveURL(/\/signin/);
	// A text file, so that even a broken guard could not reach the model.
	const res = await context.request.post(`${BASE}/foods/new?/read`, {
		multipart: {
			photo: { name: 'a.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('not a photo') }
		},
		headers: { origin: BASE, accept: 'text/html' },
		maxRedirects: 0
	});
	console.log('signed-out POST', res.status(), res.headers()['location']);
	expect([302, 303, 307]).toContain(res.status());
	expect(res.headers()['location']).toContain('/signin');
	await shot(page, 'label-import-signed-out');
	await context.close();
});

test('wrong file type', async ({ page }) => {
	await open(page, '/foods/new');
	const before = await counter(page);
	await field(page, 'name').fill('qa-nlp-typed');
	await field(page, 'kcal').fill('111');
	for (const [slug, file] of [
		[
			'pdf',
			{
				name: 'label.pdf',
				mimeType: 'application/pdf',
				buffer: Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\n%%EOF')
			}
		],
		[
			'renamed-text',
			{
				name: 'label.jpg',
				mimeType: 'image/jpeg',
				buffer: Buffer.from('just some text, not a picture')
			}
		]
	] as const) {
		await page.locator('#label-photo').setInputFiles(file);
		const done = page.waitForResponse((r) => r.url().includes('?/read'));
		await read(page).click();
		await done;
		await expect(page.getByRole('alert')).toContainText(/JPEG/);
		await expect(page.getByRole('alert')).toContainText(/PNG/);
		await expect(page.getByRole('alert')).toContainText(/WebP/i);
		console.log(slug, '->', await page.getByRole('alert').textContent());
		await expect(field(page, 'name')).toHaveValue('qa-nlp-typed');
		await expect(field(page, 'kcal')).toHaveValue('111');
		expect(await counter(page)).toBe(before);
		await shot(page, `label-import-wrong-type-${slug}`);
		await page.waitForLoadState('networkidle');
	}
	await open(page, '/foods/new');
	expect(await counter(page)).toBe(before);
});

test('oversize file that cannot be shrunk is refused', async ({ page }) => {
	await open(page, '/foods/new');
	const before = await counter(page);
	await field(page, 'name').fill('qa-nlp-typed');
	await page.locator('#label-photo').setInputFiles({
		name: 'big.jpg',
		mimeType: 'image/jpeg',
		buffer: randomBytes(6 * 1024 * 1024)
	});
	await read(page).click();
	await expect(page.getByRole('alert')).toContainText('5 MB');
	await expect(field(page, 'name')).toHaveValue('qa-nlp-typed');
	expect(await counter(page)).toBe(before);
	await shot(page, 'label-import-oversize-refused');
});

test('network failure keeps the typed values', async ({ page }) => {
	await open(page, '/foods/new');
	await field(page, 'name').fill('qa-nlp-typed');
	await field(page, 'kcal').fill('111');
	await page.route('**/foods/new?/read', (r) => r.abort());
	await page
		.locator('#label-photo')
		.setInputFiles({ name: 'a.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('x') });
	await read(page).click();
	await expect(page.getByRole('alert')).toBeVisible();
	console.log('network ->', await page.getByRole('alert').textContent());
	await expect(field(page, 'name')).toHaveValue('qa-nlp-typed');
	await expect(field(page, 'kcal')).toHaveValue('111');
	await shot(page, 'label-import-network-failure');
});

test('serving of part of a unit, reopened unchanged, private, edit page has no photo', async ({
	page,
	other
}) => {
	await deleteOwnFoods(page, 'qa-nlp-Granola typed');
	const path = await create(page, {
		name: 'qa-nlp-Granola typed',
		servingName: '2/3 cup',
		servingGrams: '55',
		...core,
		sodiumMg: '160'
	});
	await expect(page.locator('[data-units]')).toContainText('1 cup = 82.5 g');
	await expect(page.locator('main')).toContainText(/2\/3 cup,\s*55 g/);
	await shot(page, 'foods-serving-part-of-unit');
	const panel = await page.locator('main').innerText();

	await open(page, `${path}/edit`);
	await expect(page.locator('input[type="file"]')).toHaveCount(0);
	await expect(page.getByText('Fill from a label photo')).toHaveCount(0);
	await shot(page, 'label-import-no-photo-edit-page');
	const before = await formValues(page);
	await page.getByRole('button', { name: 'Save changes' }).click();
	await page.waitForURL((u) => u.pathname === path);
	await page.getByRole('heading', { name: 'qa-nlp-Granola typed' }).waitFor();
	expect(await page.locator('main').innerText()).toBe(panel);
	await shot(page, 'foods-reopened-unchanged');
	await open(page, `${path}/edit`);
	const after = await formValues(page);
	console.log('edit before', JSON.stringify(before), '\nedit after', JSON.stringify(after));
	expect(after).toEqual(before);

	await open(other, path);
	await expect(other.getByText('We could not find that')).toBeVisible();
	await shot(other, 'foods-private-other-account');
	await expect(await ownFoodLinks(other, 'qa-nlp-Granola')).toHaveCount(0);
});

test('serving of several pieces and unknown is not zero', async ({ page }) => {
	await deleteOwnFoods(page, 'qa-nlp-Cookies');
	await create(page, {
		name: 'qa-nlp-Cookies',
		servingName: '2 cookies',
		servingGrams: '30',
		kcal: '140',
		fatG: '6',
		carbsG: '20',
		proteinG: '2'
	});
	await expect(page.locator('[data-units]')).toContainText('1 cookie = 15 g');
	await shot(page, 'foods-serving-several-pieces');
	// Unknown is not zero: fiber was left blank.
	await expect(page.locator('[data-facts-panel] dd[data-nutrient="Dietary fiber"]')).toHaveText(
		/not given/i
	);
});

test('entered per serving', async ({ page }) => {
	await deleteOwnFoods(page, 'qa-nlp-Protein bar');
	const path = await create(page, {
		name: 'qa-nlp-Protein bar',
		servingName: '1 bar',
		servingGrams: '60',
		kcal: '230',
		proteinG: '20',
		carbsG: '25',
		fatG: '8',
		sodiumMg: '300'
	});
	await expect(page.locator('[data-units]')).toContainText('1 bar = 60 g');
	await expect(page.locator('main')).toContainText('300');
	await shot(page, 'foods-entered-per-serving');
	await open(page, `${path}/edit`);
	await expect(page.locator('[data-per100]')).toContainText(
		'383.3 kcal, 33.3 g protein, 41.7 g carbs, 13.3 g fat'
	);
});

test('invalid numbers and parts larger than the whole', async ({ page }) => {
	await open(page, '/foods/new');
	await fill(page, { name: 'qa-nlp-Invalid', servingGrams: '55', ...core, proteinG: '-3' });
	await save(page);
	await expect(field(page, 'proteinG')).toHaveAttribute('aria-invalid', 'true');
	await shot(page, 'foods-invalid-numbers');
	await fill(page, { proteinG: '3', satFatG: '10' });
	await save(page);
	await expect(field(page, 'satFatG')).toHaveAttribute('aria-invalid', 'true');
	await expect(page.locator('#food-satFatG-error')).toBeVisible();
	await shot(page, 'foods-part-larger-fat');
	await fill(page, { satFatG: '1', carbsG: '25', sugarsG: '30' });
	await save(page);
	await expect(field(page, 'sugarsG')).toHaveAttribute('aria-invalid', 'true');
	await shot(page, 'foods-part-larger-sugars');
	await expect(await ownFoodLinks(page, 'qa-nlp-Invalid')).toHaveCount(0);
});

test('create and add from the plan, which offers no photo', async ({ page }) => {
	const name = 'qa-nlp-Greek yogurt';
	await deleteOwnFoods(page, name);
	await open(page, `/plan?week=${WEEK}`);
	await openAdd(page, 'Mon breakfast');
	await searchFood(page, name);
	await dialog(page)
		.getByRole('button', { name: `Create “${name}”` })
		.click();
	const d = dialog(page);
	await expect(d.locator('input[name="servingGrams"]')).toBeVisible();
	await expect(d.locator('input[type="file"]')).toHaveCount(0);
	await shot(page, 'label-import-no-photo-plan-dialog');
	await d.getByRole('radio', { name: 'Per 100 g' }).check();
	for (const [k, v] of Object.entries({ kcal: '97', proteinG: '9', carbsG: '4', fatG: '5' }))
		await d.locator(`input[name="${k}"]`).fill(v);
	await d.getByLabel('Amount').fill('170');
	await d.getByRole('button', { name: 'Create food and add' }).click();
	await expect(dialog(page)).toHaveCount(0);
	await expect(
		page.getByRole('group', { name: 'Mon breakfast', exact: true }).filter({ visible: true })
	).toContainText(name);
	await shot(page, 'foods-create-and-add');
	const res = await page.request.get(`${BASE}/plan/foods?q=greek`);
	expect(JSON.stringify(await res.json())).toContain(name);
});

test('recipe New food and quick log offer no photo', async ({ page }) => {
	await open(page, '/recipes/new');
	await page.getByLabel('Name, row 1').fill('qa-nlp-zzz');
	await page.getByRole('button', { name: 'Match food, row 1' }).click();
	await page.getByRole('button', { name: 'New food' }).click();
	await expect(
		dialog(page).filter({ visible: true }).getByRole('heading', { name: 'New food' })
	).toBeVisible();
	await expect(page.locator('dialog[open] input[type="file"]')).toHaveCount(0);
	await shot(page, 'label-import-no-photo-recipe-new-food');

	await open(page, '/nutrition');
	await page.getByRole('button', { name: 'New food' }).click();
	await expect(
		page.locator('dialog[open]').getByRole('heading', { name: 'New food' })
	).toBeVisible();
	await expect(page.locator('dialog[open] input[type="file"]')).toHaveCount(0);
	await shot(page, 'label-import-no-photo-quick-log');
});

test('phone width add page', async ({ page }) => {
	await page.setViewportSize({ width: 375, height: 812 });
	await open(page, '/foods/new');
	await expect(read(page)).toBeVisible();
	const widths = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
	console.log('phone widths', widths);
	expect(widths[0]).toBeLessThanOrEqual(widths[1]);
	await shot(page, 'regression-phone-add-food');
});

test('regression: top-level pages load', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	for (const p of [
		'recipes',
		'recipes/new',
		'recipes/import',
		'plan',
		'grocery',
		'leftovers',
		'nutrition',
		'foods'
	]) {
		const res = await page.goto(`/${p}`);
		expect(res!.status(), p).toBe(200);
		await page.locator('html[data-hydrated="true"]').waitFor();
		await expect(page.locator('h1').first()).toBeVisible();
		await shot(page, `regression-${p.replace('/', '-')}`);
	}
	expect(errors).toEqual([]);
});
