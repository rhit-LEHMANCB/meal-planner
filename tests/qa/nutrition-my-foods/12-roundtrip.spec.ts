import { test, expect, open, shot, createFoodPage, type FoodSpec } from './support';

const CAP = 'foods';
test.use({ actionTimeout: 15_000, viewport: { width: 1280, height: 1000 } });
test.describe.configure({ mode: 'serial' });

const cases: { slug: string; spec: FoodSpec }[] = [
	{
		slug: 'label-60g',
		spec: {
			name: 'qa-rt-label60', mode: 'serving', servingGrams: '60', servingName: '1 bar',
			kcal: '230', protein: '20', carbs: '25', fat: '8'
		}
	},
	{
		slug: 'per100-decimals',
		spec: {
			name: 'qa-rt-per100', mode: 'per100', kcal: '250', protein: '12.34', carbs: '30', fat: '9',
			extras: { 'Sodium (mg)': '523.4' }
		}
	},
	{
		slug: 'label-30g',
		spec: {
			name: 'qa-rt-label30', mode: 'serving', servingGrams: '30', servingName: '1 scoop',
			kcal: '110', protein: '7', carbs: '13', fat: '3.5',
			extras: { 'Sodium (mg)': '95', 'Saturated fat (g)': '1.5', 'Dietary fiber (g)': '2' }
		}
	}
];

for (const c of cases) {
	test(`Edit round trip is clean and lossless: ${c.slug}`, async ({ page }) => {
		const id = await createFoodPage(page, c.spec);
		const panel = () => page.locator('main').innerText();
		const before = await panel();
		await open(page, `/foods/${id}/edit`);
		const values = await page.locator('form input:not([type=hidden]):not([type=radio])').evaluateAll((els) =>
			els.map((e) => (e as HTMLInputElement).name + '=' + (e as HTMLInputElement).value)
		);
		console.log(c.slug, JSON.stringify(values));
		for (const v of values) {
			const val = v.split('=')[1];
			// no float noise such as 383.33333 or 0.30000000004
			expect(val, v).not.toMatch(/\d\.\d{5,}/);
		}
		await shot(page, CAP, `edit-form-clean-${c.slug}`);
		await page.getByRole('button', { name: 'Save changes' }).click();
		await expect(page.getByRole('heading', { level: 1, name: c.spec.name, exact: true })).toBeVisible();
		const after = await panel();
		expect(after).toBe(before);
		// and a second round
		await open(page, `/foods/${id}/edit`);
		await page.getByRole('button', { name: 'Save changes' }).click();
		await expect(page.getByRole('heading', { level: 1, name: c.spec.name, exact: true })).toBeVisible();
		expect(await panel()).toBe(before);
		await shot(page, CAP, `unchanged-after-save-${c.slug}`);
	});
}
