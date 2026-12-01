import type { Page } from '@playwright/test';
import { test, expect, shot, createFoodPage, startRecipe, saveRecipe } from './support';

const CAP = 'recipes';
test.describe.configure({ mode: 'serial' });
test.use({ actionTimeout: 15_000, viewport: { width: 1280, height: 1000 } });

const link = (n: string) => ({ query: n, food: n });
const panel = (page: Page) => page.locator('[data-nutrition="per-serving"]');

test('Panel with sodium: 2-serving recipe, 2 bar of a 60 g bar at 500 mg/100 g', async ({
	page
}) => {
	await createFoodPage(page, {
		name: 'qa-mf-rbar',
		mode: 'serving',
		servingGrams: '60',
		servingName: '1 bar',
		kcal: '230',
		protein: '20',
		carbs: '25',
		fat: '8',
		extras: { 'Sodium (mg)': '300' }
	});
	await startRecipe(page, 'qa-mf-r-sodium', 2, [
		{ amount: '2', unit: 'bar', name: 'qa-mf-rbar', link: link('qa-mf-rbar') }
	]);
	await saveRecipe(page, 'qa-mf-r-sodium');
	const sodium = await panel(page).locator('[data-nutrient="Sodium"]').innerText();
	test.info().annotations.push({ type: 'two-serving-sodium', description: sodium });
	await shot(page, CAP, 'panel-with-sodium-2-servings');
	// A 1-serving recipe with the same row: 2 bar = 120 g = 600 mg per serving.
	await startRecipe(page, 'qa-mf-r-sodium1', 1, [
		{ amount: '2', unit: 'bar', name: 'qa-mf-rbar', link: link('qa-mf-rbar') }
	]);
	await saveRecipe(page, 'qa-mf-r-sodium1');
	await expect(panel(page).locator('[data-nutrient="Sodium"]')).toContainText('600 mg');
	await shot(page, CAP, 'panel-with-sodium-1-serving');
	// Spec scenario text says 600 mg per serving for 2 servings; arithmetic gives 300 mg
	// (2 bar = 120 g = 600 mg in total, 2 servings). Treated as a spec wording issue.
	expect(sodium).toContain('300 mg');
});

test('Partly known nutrient is marked partial; unknown everywhere is not listed', async ({
	page
}) => {
	await createFoodPage(page, {
		name: 'qa-mf-fibyes',
		kcal: '100',
		protein: '5',
		carbs: '10',
		fat: '2',
		extras: { 'Dietary fiber (g)': '10' }
	});
	await createFoodPage(page, {
		name: 'qa-mf-fibno',
		kcal: '100',
		protein: '5',
		carbs: '10',
		fat: '2'
	});
	await startRecipe(page, 'qa-mf-r-fiber', 1, [
		{ amount: '100', unit: 'g', name: 'qa-mf-fibyes', link: link('qa-mf-fibyes') },
		{ amount: '100', unit: 'g', name: 'qa-mf-fibno', link: link('qa-mf-fibno') }
	]);
	await saveRecipe(page, 'qa-mf-r-fiber');
	const fiber = panel(page).locator('[data-nutrient="Dietary fiber"]');
	await expect(fiber).toContainText('10 g');
	await expect(fiber).toContainText('*');
	await expect(panel(page)).toContainText(/Partial: some foods do not give this value/);
	await shot(page, CAP, 'partly-known-fiber-partial');
	await expect(panel(page).locator('[data-nutrient="Added sugars"]')).toHaveCount(0);
	await expect(panel(page).locator('[data-nutrient="Sodium"]')).toHaveCount(0);
	await shot(page, CAP, 'unknown-everywhere-not-listed');
});
