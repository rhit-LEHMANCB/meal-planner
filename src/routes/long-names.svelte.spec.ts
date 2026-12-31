import { afterEach, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import FoodsPage from './foods/+page.svelte';
import FoodPage from './foods/[id]/+page.svelte';
import MealsPage from './meals/+page.svelte';
import MealPage from './meals/[id]/+page.svelte';
// Widths depend on the app's Tailwind CSS.
import './layout.css';

const long = `Avery${'very'.repeat(20)}longname`;
const food = {
	id: 'f',
	name: long,
	own: true,
	brand: null,
	kcalPer100g: 100,
	proteinPer100g: 1,
	carbsPer100g: 1,
	fatPer100g: 1,
	extras: {},
	servingGrams: 30,
	servingName: `1 ${long}`,
	units: [{ unit: long, grams: 30 }]
};
const meal = {
	id: 'm',
	name: long,
	items: [{ kind: 'food', foodId: 'f', name: long, amount: 1, unit: 'g', units: ['g'] }],
	kcal: 987,
	partial: false
};

const pages: [string, unknown, unknown][] = [
	['My foods', FoodsPage, { q: '', foods: [food] }],
	[
		'a food',
		FoodPage,
		{ food, usage: { recipeRows: 0, plannedEntries: 0, savedMeals: 0, logEntries: 0 } }
	],
	['My foods with no match', FoodsPage, { q: long, foods: [] }],
	['My meals', MealsPage, { meals: [meal] }],
	['a meal', MealPage, { meal, recipes: [{ id: 'r', title: long }] }]
];

afterEach(async () => {
	await page.viewport(414, 896);
});

describe('a name with one very long word on a phone', () => {
	it.each(pages)('fits the width of %s', async (_, component, data) => {
		// 375 px less the layout's side padding.
		await page.viewport(335, 812);
		const screen = render(component as never, { data } as never);
		await expect.element(screen.getByText(long).first()).toBeInTheDocument();
		// Text can spill out of a box that itself fits, so check what the page would scroll to.
		const root = document.scrollingElement!;
		expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth);
		for (const el of screen.container.querySelectorAll<HTMLElement>('h1, li, li span'))
			expect(el.getBoundingClientRect().right).toBeLessThanOrEqual(root.clientWidth);
	});
});
