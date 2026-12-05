// QA for the foods capability of food-search-plain-foods (dev site).
import {
	createOwnFood,
	deleteOwnFoods,
	dialog,
	expect,
	openAdd,
	OWN,
	searchFood,
	searchFoodsApi,
	shot,
	test,
	WEEK
} from './support';
import { open } from '../helpers';

const CAP = 'foods';
test.describe.configure({ mode: 'serial' });

const names = async (page: import('@playwright/test').Page, q: string) =>
	(await searchFoodsApi(page, q)).foods.map((f) => f.name);

/** Types in the plan Add dialog's Food tab and returns the visible result names. */
const dialogSearch = async (page: import('@playwright/test').Page, q: string) => {
	await open(page, `/plan?week=${WEEK}`);
	await openAdd(page, 'Mon dinner');
	await searchFood(page, q);
	await expect(dialog(page).getByRole('radio').first()).toBeVisible();
	return dialog(page).getByRole('radio');
};

test('setup: remove leftovers of earlier runs and create the own food', async ({ page }) => {
	await deleteOwnFoods(page);
	await createOwnFood(page, OWN);
});

test('Search finds a custom food', async ({ page }) => {
	await dialogSearch(page, 'salt fl');
	await expect(dialog(page).getByRole('radio', { name: new RegExp(OWN) })).toBeVisible();
	expect((await names(page, 'salt fl'))[0]).toBe(OWN);
	await shot(page, CAP, 'search-finds-a-custom-food');
});

test('No match', async ({ page }) => {
	await open(page, `/plan?week=${WEEK}`);
	await openAdd(page, 'Mon dinner');
	await searchFood(page, 'qa-fsp-zzqx wibble');
	await expect(dialog(page).getByText(/No foods match/)).toBeVisible();
	await expect(
		dialog(page).getByRole('button', { name: 'Create \u201cqa-fsp-zzqx wibble\u201d' })
	).toBeVisible();
	await shot(page, CAP, 'no-match');
});

test('Plural matches singular', async ({ page }) => {
	await dialogSearch(page, 'eggs');
	expect((await names(page, 'eggs'))[0]).toBe('Egg, whole, raw, fresh');
	await expect(dialog(page).locator('label:has(input[name="foodId"])').first()).toContainText(
		'Egg, whole, raw, fresh'
	);
	await shot(page, CAP, 'plural-matches-singular');
});

test('Name starting with the word ranks first', async ({ page }) => {
	await dialogSearch(page, 'rice');
	const list = await names(page, 'rice');
	const firstRice = list.findIndex((n) => /^Rice, white/.test(n));
	const crackers = list.findIndex((n) => /^Crackers, rice/.test(n));
	expect(firstRice).toBeGreaterThanOrEqual(0);
	expect(crackers === -1 || firstRice < crackers).toBe(true);
	await expect(dialog(page).locator('label:has(input[name="foodId"])').first()).toContainText(
		/Rice, /
	);
	console.log('rice:', list.slice(0, 8).join(' | '), '| crackers index', crackers);
	await shot(page, CAP, 'name-starting-with-the-word-ranks-first');
});

test('Descriptor not required: kosher salt', async ({ page }) => {
	await dialogSearch(page, 'kosher salt');
	// The own food "qa-fsp-Salt flakes" exists, so it leads; check Salt, table is present and ahead of foods merely containing salt.
	const list = await names(page, 'kosher salt');
	console.log('kosher salt:', list.slice(0, 6).join(' | '));
	expect(list).toContain('Salt, table');
	await shot(page, CAP, 'descriptor-not-required-kosher-salt');
});

test('Descriptor not required: ground coriander', async ({ page }) => {
	await dialogSearch(page, 'ground coriander');
	expect((await names(page, 'ground coriander'))[0]).toBe('Spices, coriander seed');
	await expect(dialog(page).locator('label:has(input[name="foodId"])').first()).toContainText(
		'Spices, coriander seed'
	);
	await shot(page, CAP, 'descriptor-not-required-ground-coriander');
});

test("The food's own name ranks above foods made with it", async ({ page }) => {
	await dialogSearch(page, 'whole milk');
	const list = await names(page, 'whole milk');
	const milk = list.indexOf('Milk, whole, 3.25% milkfat, with added vitamin D');
	const yogurt = list.indexOf('Yogurt, plain, whole milk');
	expect(milk).toBe(0);
	expect(yogurt === -1 || milk < yogurt).toBe(true);
	await expect(dialog(page).locator('label:has(input[name="foodId"])').first()).toContainText(
		'Milk, whole, 3.25% milkfat, with added vitamin D'
	);
	await shot(page, CAP, 'foods-own-name-ranks-above-foods-made-with-it');
});

test('Common ingredient', async ({ page }) => {
	await dialogSearch(page, 'spaghetti');
	const list = await names(page, 'spaghetti');
	expect(list[0]).toBe('Pasta, dry, enriched');
	expect(list.indexOf('Spaghetti, spinach, dry')).toBeGreaterThan(0);
	await expect(dialog(page).locator('label:has(input[name="foodId"])').first()).toContainText(
		'Pasta, dry, enriched'
	);
	await shot(page, CAP, 'common-ingredient');
});

test('Own food still first', async ({ page }) => {
	await dialogSearch(page, 'kosher salt');
	const list = await names(page, 'kosher salt');
	expect(list[0]).toBe(OWN);
	expect(list[1]).toBe('Salt, table');
	await expect(dialog(page).locator('label:has(input[name="foodId"])').first()).toContainText(OWN);
	await shot(page, CAP, 'own-food-still-first');
});

test("Another user cannot see the first user's custom food in search", async ({ other }) => {
	for (const q of ['qa-fsp', 'salt flakes', 'kosher salt']) {
		expect(await names(other, q)).not.toContain(OWN);
	}
	await open(other, `/plan?week=${WEEK}`);
	await openAdd(other, 'Mon dinner');
	await searchFood(other, 'kosher salt');
	await expect(dialog(other).getByRole('radio', { name: 'Salt, table' })).toBeVisible();
	await expect(dialog(other).getByRole('radio', { name: new RegExp(OWN) })).toHaveCount(0);
	expect((await names(other, 'kosher salt'))[0]).toBe('Salt, table');
	await shot(other, CAP, 'other-user-does-not-see-custom-food');
});

test('cleanup: delete the own food', async ({ page }) => {
	await deleteOwnFoods(page);
	await open(page, '/foods?q=qa-fsp');
	await expect(page.getByRole('link', { name: /qa-fsp-/ })).toHaveCount(0);
	expect(await names(page, 'salt flakes')).not.toContain(OWN);
});
