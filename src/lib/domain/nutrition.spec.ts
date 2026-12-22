import { describe, expect, it } from 'vitest';
import {
	amountGrams,
	dayTotals,
	entryNutrition,
	goalProgress,
	ingredientGrams,
	macrosForGrams,
	perServing,
	recipeNutrition,
	sumMacros,
	rowConverts,
	weekAverage,
	type EntryForNutrition,
	type FoodNutrition,
	type IngredientForNutrition,
	type RecipeNutrition
} from './nutrition';

const turkey = { kcalPer100g: 150, proteinPer100g: 20, carbsPer100g: 0, fatPer100g: 8 };
const m0 = { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0 };

const food = (id: string, kcal: number, units: Record<string, number> = {}): FoodNutrition => ({
	id,
	kcalPer100g: kcal,
	proteinPer100g: 10,
	carbsPer100g: 10,
	fatPer100g: 10,
	units
});

const row = (fields: Partial<IngredientForNutrition>): IngredientForNutrition => ({
	name: 'x',
	quantity: null,
	unit: null,
	foodId: null,
	grams: null,
	...fields
});

describe('macros', () => {
	it('scales per-100g values to the amount used', () => {
		expect(macrosForGrams(turkey, 200)).toEqual({
			kcal: 300,
			proteinG: 40,
			carbsG: 0,
			fatG: 16,
			extras: {}
		});
	});

	it('sums and divides into servings', () => {
		const total = sumMacros([macrosForGrams(turkey, 200), macrosForGrams(turkey, 100)]);
		expect(perServing(total, 3)).toEqual({
			kcal: 150,
			proteinG: 20,
			carbsG: 0,
			fatG: 8,
			extras: {}
		});
	});
});

describe('amount weight', () => {
	const rice = food('rice', 130, { cup: 185 });
	const onion = food('onion', 40, { each: 110 });

	it('converts weight units', () => {
		expect(amountGrams(1, 'lb', rice)).toBeCloseTo(453.6, 1);
	});

	it('uses the food unit, also when written out', () => {
		expect(amountGrams(2, 'cup', rice)).toBe(370);
		expect(amountGrams(2, 'cups', rice)).toBe(370);
	});

	it('uses each for a count with no unit', () => {
		expect(amountGrams(2, null, onion)).toBe(220);
	});

	it('is null for an unknown unit or no amount', () => {
		expect(amountGrams(1, 'bunch', rice)).toBeNull();
		expect(amountGrams(null, 'g', rice)).toBeNull();
	});

	it('falls back to the grams entered on the row', () => {
		const cilantro = food('c', 23);
		expect(ingredientGrams(row({ quantity: 1, unit: 'bunch', grams: 60 }), cilantro)).toBe(60);
		expect(ingredientGrams(row({ quantity: 1, unit: 'bunch' }), cilantro)).toBeNull();
		expect(ingredientGrams(row({ quantity: 1, unit: 'g', grams: 60 }), cilantro)).toBe(1);
	});

	it('has no weight without a food', () => {
		expect(ingredientGrams(row({ quantity: 100, unit: 'g' }), undefined)).toBeNull();
	});

	it('uses a weight written in the note before the food unit', () => {
		const beans = food('b', 100, { can: 254 });
		const can = { quantity: 2, unit: 'cans' };
		expect(ingredientGrams(row(can), beans)).toBe(508);
		expect(ingredientGrams(row({ ...can, note: '15 oz, drained' }), beans)).toBeCloseTo(850.485);
		// A weight unit is the amount itself.
		expect(ingredientGrams(row({ quantity: 100, unit: 'g', note: '4 oz' }), beans)).toBe(100);
	});

	it('weighs a named size with the food unit of that size', () => {
		const egg = food('e', 143, { each: 44, large: 50 });
		expect(ingredientGrams(row({ quantity: 2, name: 'large eggs' }), egg)).toBe(100);
		expect(ingredientGrams(row({ quantity: 2, name: 'jumbo eggs' }), egg)).toBe(88);
		expect(ingredientGrams(row({ quantity: 2, name: 'eggs' }), egg)).toBe(88);
	});

	it('weighs a bare count with the unit its name ends with', () => {
		const tortilla = food('t', 325, { tortilla: 32 });
		const six = { quantity: 6, name: 'flour tortillas' };
		expect(ingredientGrams(row(six), tortilla)).toBe(192);
		expect(ingredientGrams(row({ ...six, name: 'Flour tortillas, warmed' }), tortilla)).toBe(192);
		expect(ingredientGrams(row({ ...six, name: 'small flour tortillas' }), tortilla)).toBe(192);
		expect(ingredientGrams(row({ ...six, unit: 'each' }), tortilla)).toBe(192);
		// A converted count replaces an AI estimate, never a weight the user typed.
		expect(ingredientGrams(row({ ...six, grams: 72, gramsSource: 'ai' }), tortilla)).toBe(192);
		expect(ingredientGrams(row({ ...six, grams: 72, gramsSource: 'user' }), tortilla)).toBe(72);
		const garlic = food('g', 149, { clove: 3, cup: 136 });
		expect(ingredientGrams(row({ quantity: 2, name: 'garlic cloves' }), garlic)).toBe(6);
		const cookie = food('k', 480, { cookie: 12 });
		expect(ingredientGrams(row({ quantity: 6, name: 'sandwich cookies' }), cookie)).toBe(72);
		// How it is cut is not its size.
		const celery = food('ce', 14, { stalk: 64 });
		const cut = { quantity: 2, name: 'celery stalks', note: 'cut into 1-inch pieces' };
		expect(ingredientGrams(row(cut), celery)).toBe(128);
		for (const note of [
			'large dice',
			'1-inch pieces',
			'1/2-inch thick slices',
			'sliced 1 inch thick'
		])
			expect(ingredientGrams(row({ ...cut, note }), celery), note).toBe(128);
		// What it is for is not the item.
		const corn = food('co', 218, { tortilla: 24, enchilada: 19 });
		const forDish = { quantity: 8, name: 'corn tortillas for enchiladas' };
		expect(ingredientGrams(row(forDish), corn)).toBe(192);
	});

	it('does not weigh a count by a unit that is not one ordinary item', () => {
		const grams = (name: string, units: Record<string, number>, quantity: number | null = 6) =>
			ingredientGrams(row({ quantity, name }), food('f', 100, units));
		expect(grams('large flour tortillas', { tortilla: 32 })).toBeNull();
		expect(grams('flour tortillas, large', { tortilla: 32 })).toBeNull();
		expect(grams('10-inch flour tortillas', { tortilla: 32 })).toBeNull();
		expect(grams('flour tortillas (8 inch)', { tortilla: 32 })).toBeNull();
		expect(grams('burrito-size flour tortillas', { tortilla: 32 })).toBeNull();
		expect(grams('mini bagels', { bagel: 99 })).toBeNull();
		expect(grams('big bagels', { bagel: 99 })).toBeNull();
		// USDA's salmon fillet is a whole side, not a portion.
		expect(grams('salmon fillets', { fillet: 396 })).toBeNull();
		expect(grams('ripe large avocados', { avocado: 201 })).toBeNull();
		for (const note of [
			'10-inch',
			'about 10-inch',
			'10 to 12 inches',
			'8"',
			'warmed; large',
			'10-inch cut into strips'
		])
			expect(
				ingredientGrams(
					row({ quantity: 6, name: 'flour tortillas', note }),
					food('t', 325, { tortilla: 32 })
				),
				note
			).toBeNull();
		expect(grams('peanut butter cups', { cup: 258 })).toBeNull();
		expect(grams('back ribs', { ribs: 1197 })).toBeNull();
		expect(grams('tortilla chips', { tortilla: 32 })).toBeNull();
		expect(grams('flour tortillas', { tortilla: 32 }, null)).toBeNull();
		// The food's "each" still comes first.
		expect(grams('peppers', { pepper: 45, each: 119 }, 1)).toBe(119);
	});

	it('keeps a weight the user typed over a written one, but not an AI estimate', () => {
		const beans = food('b', 100);
		const can = { quantity: 1, unit: 'can', note: '400 g', grams: 240 };
		expect(ingredientGrams(row({ ...can, gramsSource: 'user' }), beans)).toBe(240);
		expect(ingredientGrams(row({ ...can, gramsSource: 'ai' }), beans)).toBe(400);
	});

	it('tells whether a row converts for a food unit list', () => {
		const converts = (unit: string | null, units: string[], note: string | null = null) =>
			rowConverts({ name: 'x', quantity: 1, unit, note, grams: null }, units);
		expect(converts('tablespoons', ['g', 'cup'])).toBe(true);
		expect(converts('oz', ['g'])).toBe(true);
		expect(converts('bunch', ['g'])).toBe(false);
		expect(converts(null, ['g'])).toBe(false);
		expect(converts(null, ['g', 'each'])).toBe(true);
		expect(converts('can', ['g'], '15 oz')).toBe(true);
	});
});

describe('recipeNutrition', () => {
	const foods = new Map([
		['chicken', food('chicken', 165)],
		['rice', food('rice', 130)]
	]);

	it('sums linked rows per serving', () => {
		const result = recipeNutrition(
			[
				row({ quantity: 200, unit: 'g', foodId: 'chicken' }),
				row({ quantity: 100, unit: 'g', foodId: 'rice' })
			],
			foods,
			2
		);
		expect(result.perServing.kcal).toBe(230);
		expect(result).toMatchObject({ counted: 2, total: 2, partial: false });
	});

	it('is partial when rows have no food or no weight', () => {
		const rows = [
			row({ quantity: 200, unit: 'g', foodId: 'chicken' }),
			row({ quantity: 1, unit: 'pinch', foodId: 'rice' }),
			row({ quantity: 1, unit: 'pinch', name: 'saffron' })
		];
		const result = recipeNutrition(rows, foods, 1);
		expect(result.perServing.kcal).toBe(330);
		expect(result).toMatchObject({ counted: 1, total: 3, partial: true });
	});

	it('counts rows that use an AI weight estimate', () => {
		const result = recipeNutrition(
			[
				row({ quantity: 1, unit: 'bunch', foodId: 'rice', grams: 60, gramsSource: 'ai' }),
				row({ quantity: 1, unit: 'bunch', foodId: 'rice', grams: 40, gramsSource: 'user' }),
				// Converts by weight, so the stored estimate is not what counts.
				row({ quantity: 100, unit: 'g', foodId: 'rice', grams: 90, gramsSource: 'ai' })
			],
			foods,
			1
		);
		expect(result).toMatchObject({ counted: 3, estimated: 1 });
		expect(result.perServing.kcal).toBeCloseTo(130 * 2, 5);
	});

	it('ignores rows without a name', () => {
		expect(recipeNutrition([row({ name: ' ' })], foods, 1)).toMatchObject({ total: 0 });
	});

	it('has no nutrition yet when nothing is linked', () => {
		const result = recipeNutrition([row({ quantity: 1, unit: 'cup' })], foods, 4);
		expect(result.perServing.kcal).toBe(0);
		expect(result).toMatchObject({ counted: 0, total: 1, partial: true });
	});

	it('ignores foods the user cannot see', () => {
		const result = recipeNutrition([row({ quantity: 100, unit: 'g', foodId: 'other' })], foods, 1);
		expect(result).toMatchObject({ counted: 0, partial: true });
	});
});

describe('entries and days', () => {
	const recipe = (kcal: number, partial = false): RecipeNutrition => ({
		perServing: { kcal, proteinG: 0, carbsG: 0, fatG: 0 },
		counted: 1,
		total: 1,
		partial,
		estimated: 0
	});
	const recipes = new Map([
		['a', recipe(230)],
		['b', recipe(400)],
		['c', recipe(100, true)]
	]);
	const foods = new Map([['yogurt', food('yogurt', 97)]]);
	const entry = (fields: Partial<EntryForNutrition>): EntryForNutrition => ({
		date: '2026-11-09',
		kind: 'cook',
		recipeId: null,
		servings: 1,
		foodId: null,
		amount: null,
		unit: null,
		...fields
	});
	const nutrition = (e: EntryForNutrition) => ({
		date: e.date,
		nutrition: entryNutrition(e, recipes, foods)
	});

	it('counts a cook, a leftover and a food', () => {
		const entries = [
			entry({ kind: 'cook', recipeId: 'a', servings: 1 }),
			entry({ kind: 'leftover', recipeId: 'b', servings: 2 }),
			entry({ kind: 'food', foodId: 'yogurt', amount: 170, unit: 'g' })
		].map(nutrition);
		const [monday, tuesday] = dayTotals(['2026-11-09', '2026-11-10'], entries, []);
		expect(Math.round(monday.total.kcal)).toBe(1195);
		expect(monday.leftover.kcal).toBe(800);
		expect(Math.round(monday.planned.kcal)).toBe(395);
		expect(monday.partial).toBe(false);
		expect(tuesday).toMatchObject({ hasEntries: false, partial: false });
		expect(tuesday.total.kcal).toBe(0);
	});

	it('marks a day partial for a partial recipe, a missing recipe or a food without weight', () => {
		for (const e of [
			entry({ recipeId: 'c' }),
			entry({ recipeId: 'missing' }),
			entry({ kind: 'food', foodId: 'yogurt', amount: 1, unit: 'cup' })
		]) {
			expect(dayTotals(['2026-11-09'], [nutrition(e)], [])[0].partial).toBe(true);
		}
	});

	it('adds logged entries as their own part', () => {
		const logs = [{ date: '2026-11-09', macros: { kcal: 95, proteinG: 0, carbsG: 0, fatG: 0 } }];
		const [day] = dayTotals(['2026-11-09'], [], logs);
		expect(day).toMatchObject({ hasEntries: true });
		expect(day.logged.kcal).toBe(95);
		expect(day.total.kcal).toBe(95);
	});

	it('averages only days with entries', () => {
		const logs = [
			{ date: '2026-11-09', macros: { kcal: 1800, proteinG: 100, carbsG: 0, fatG: 0 } },
			{ date: '2026-11-10', macros: { kcal: 2200, proteinG: 120, carbsG: 0, fatG: 0 } }
		];
		const days = dayTotals(['2026-11-09', '2026-11-10', '2026-11-11'], [], logs);
		expect(weekAverage(days)).toEqual({ kcal: 2000, proteinG: 110, carbsG: 0, fatG: 0 });
		expect(weekAverage(dayTotals(['2026-11-09'], [], []))).toBeNull();
	});
});

describe('goalProgress', () => {
	it('shows what is left', () => {
		expect(goalProgress(1540.4, 2000)).toEqual({
			value: 1540,
			goal: 2000,
			left: 460,
			over: 0,
			percent: 77
		});
	});

	it('shows what is over and caps the bar', () => {
		expect(goalProgress(2300, 2000)).toMatchObject({ left: 0, over: 300, percent: 100 });
	});

	it('handles a zero goal', () => {
		expect(goalProgress(10, 0)).toMatchObject({ percent: 0, over: 10 });
	});
});

describe('extra nutrients', () => {
	const salty = { ...turkey, extras: { sodiumMg: 500, fiberG: 2 } };
	const plain = { ...turkey, extras: { fiberG: 1 } };
	const blank = { ...turkey };

	it('scales known extras and leaves unknown ones out', () => {
		expect(macrosForGrams(salty, 200).extras).toEqual({
			sodiumMg: { value: 1000, partial: false },
			fiberG: { value: 4, partial: false }
		});
		expect(macrosForGrams({ ...turkey, extras: { sodiumMg: null } }, 100).extras).toEqual({});
	});

	it('marks a nutrient partial when a counted food lacks it', () => {
		const day = sumMacros([macrosForGrams(salty, 100), macrosForGrams(blank, 100)]);
		expect(day.extras?.sodiumMg).toEqual({ value: 500, partial: true });
	});

	it('is not partial when every counted food knows it', () => {
		const day = sumMacros([macrosForGrams(salty, 100), macrosForGrams(plain, 100)]);
		expect(day.extras?.fiberG).toEqual({ value: 3, partial: false });
		expect(day.extras?.sodiumMg).toEqual({ value: 500, partial: true });
	});

	it('leaves out a nutrient no food knows, and ignores empty sums', () => {
		const day = sumMacros([sumMacros([]), macrosForGrams(plain, 100)]);
		expect(day.extras).toEqual({ fiberG: { value: 1, partial: false } });
		expect(sumMacros([]).extras).toBeUndefined();
	});

	it('carries partial through scaling and recipes', () => {
		const foods = new Map([
			['a', { id: 'a', ...salty, units: {} }],
			['b', { id: 'b', ...blank, units: {} }]
		]);
		const result = recipeNutrition(
			[
				row({ quantity: 100, unit: 'g', foodId: 'a' }),
				row({ quantity: 100, unit: 'g', foodId: 'b' })
			],
			foods,
			2
		);
		expect(result.perServing.extras?.sodiumMg).toEqual({ value: 250, partial: true });
		expect(result.perServing.extras?.fiberG).toEqual({ value: 1, partial: true });
	});

	it('averages extras over active days', () => {
		const logs = [
			{
				date: '2026-11-09',
				macros: { ...m0, extras: { sodiumMg: { value: 1000, partial: false } } }
			},
			{
				date: '2026-11-10',
				macros: { ...m0, extras: { sodiumMg: { value: 2000, partial: false } } }
			}
		];
		const days = dayTotals(['2026-11-09', '2026-11-10', '2026-11-11'], [], logs);
		expect(weekAverage(days)?.extras?.sodiumMg).toEqual({ value: 1500, partial: false });
	});
});
