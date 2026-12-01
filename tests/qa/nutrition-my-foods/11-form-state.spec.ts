import { test, expect, open, shot } from './support';

const CAP = 'foods';
test.use({ actionTimeout: 15_000, viewport: { width: 1280, height: 1000 } });

test('Typed name and serving name survive choosing the "Numbers are" mode (/foods/new)', async ({ page }) => {
	await open(page, '/foods/new');
	await page.getByLabel('Name', { exact: true }).fill('qa-mf-typed');
	await page.getByLabel('Serving name').fill('1 bar');
	await page.getByRole('radio', { name: 'Per 100 g' }).check();
	await shot(page, CAP, 'mode-switch-wipes-name');
	await expect(page.getByLabel('Name', { exact: true })).toHaveValue('qa-mf-typed');
	await expect(page.getByLabel('Serving name')).toHaveValue('1 bar');
});

test('Typed name survives choosing the mode (quick log New food dialog)', async ({ page }) => {
	await open(page, '/nutrition?week=2032-03-01');
	await page.getByRole('radio', { name: 'Food' }).check();
	await page.getByRole('button', { name: 'New food' }).click();
	const d = page.getByRole('dialog');
	await d.getByLabel('Name', { exact: true }).fill('qa-mf-typed2');
	await d.getByRole('radio', { name: 'Per 100 g' }).check();
	await expect(d.getByLabel('Name', { exact: true })).toHaveValue('qa-mf-typed2');
	await d.getByRole('button', { name: 'Cancel' }).click();
});
