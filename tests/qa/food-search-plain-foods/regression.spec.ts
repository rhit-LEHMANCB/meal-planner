// Short regression pass: sign in and load each top-level page.
import { open } from '../helpers';
import { expect, shot, test } from './support';

const pages: [string, string][] = [
	['/plan', 'plan'],
	['/recipes', 'recipes'],
	['/grocery', 'grocery'],
	['/leftovers', 'leftovers'],
	['/nutrition', 'nutrition'],
	['/foods', 'foods']
];

for (const [path, slug] of pages) {
	test(`regression: ${path} loads`, async ({ page }) => {
		const errors: string[] = [];
		page.on('pageerror', (e) => errors.push(e.message));
		const res = await page.goto(path);
		expect(res?.status()).toBe(200);
		await page.locator('html[data-hydrated="true"]').waitFor();
		await expect(page.getByRole('heading').first()).toBeVisible();
		expect(errors).toEqual([]);
		await shot(page, 'regression', slug);
	});
}

test('regression: signed-in session reaches /recipes/new and /foods/new', async ({ page }) => {
	await open(page, '/recipes/new');
	await expect(page.getByLabel('Title')).toBeVisible();
	await open(page, '/foods/new');
	await expect(page.getByLabel('Name', { exact: true })).toBeVisible();
	await shot(page, 'regression', 'new-forms');
});
