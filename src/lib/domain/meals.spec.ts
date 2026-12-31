import { describe, expect, it } from 'vitest';
import {
	itemsFromEntries,
	mealNutrition,
	resolveMeal,
	type CandidateBatch,
	type MealItemInput
} from './meals';
import type { FoodNutrition, RecipeNutrition } from './nutrition';
import type { PlanEntry } from './plan';

const SUN = '2030-01-06';
const MON = '2030-01-07';
const at = { date: MON, slot: 'breakfast' as const };

const granola = (servings = 1): MealItemInput => ({ kind: 'recipe', recipeId: 'r1', servings });
const egg: MealItemInput = { kind: 'food', foodId: 'f1', amount: 2, unit: 'each' };
const batch = (over: Partial<CandidateBatch> = {}): CandidateBatch => ({
	id: 'b1',
	recipeId: 'r1',
	cookedOn: SUN,
	cookSlot: 'dinner',
	eatBy: '2030-01-10',
	free: 3,
	...over
});

describe('resolveMeal', () => {
	it('keeps foods as they are and in order', () => {
		expect(resolveMeal([egg, granola()], [], at)).toEqual([
			egg,
			{ kind: 'cook', recipeId: 'r1', servings: 1 }
		]);
	});

	it('draws from a batch that covers the item', () => {
		expect(resolveMeal([granola()], [batch()], at)).toEqual([
			{ kind: 'leftover', recipeId: 'r1', batchId: 'b1', servings: 1 }
		]);
	});

	it.each([
		['too small', { free: 1 }],
		['another recipe', { recipeId: 'r2' }],
		['past its eat-by', { eatBy: SUN }],
		['cooked in the same slot', { cookedOn: MON, cookSlot: 'breakfast' as const }],
		['cooked later that day', { cookedOn: MON, cookSlot: 'dinner' as const }]
	])('cooks when the only batch is %s', (_, over) => {
		expect(resolveMeal([granola(2)], [batch(over)], at)).toEqual([
			{ kind: 'cook', recipeId: 'r1', servings: 2 }
		]);
	});

	it('still uses a batch on its eat-by day', () => {
		expect(resolveMeal([granola()], [batch({ eatBy: MON })], at)[0].kind).toBe('leftover');
	});

	it('takes the soonest eat-by, and a batch without one last', () => {
		const batches = [
			batch({ id: 'none', eatBy: null }),
			batch({ id: 'fri', eatBy: '2030-01-11' }),
			batch({ id: 'wed', eatBy: '2030-01-09' })
		];
		expect(resolveMeal([granola()], batches, at)[0]).toMatchObject({ batchId: 'wed' });
		expect(resolveMeal([granola()], batches.slice(0, 2), at)[0]).toMatchObject({ batchId: 'fri' });
		expect(resolveMeal([granola()], batches.slice(0, 1), at)[0]).toMatchObject({
			batchId: 'none'
		});
	});

	it('counts servings earlier items of the meal took', () => {
		expect(resolveMeal([granola(2), granola(2)], [batch()], at)).toEqual([
			{ kind: 'leftover', recipeId: 'r1', batchId: 'b1', servings: 2 },
			{ kind: 'cook', recipeId: 'r1', servings: 2 }
		]);
	});
});

describe('itemsFromEntries', () => {
	const entry = (over: Partial<PlanEntry>): PlanEntry => ({
		id: 'e',
		date: MON,
		slot: 'breakfast',
		kind: 'cook',
		title: '',
		recipeId: 'r1',
		servings: 2,
		cooked: 6,
		drawn: 0,
		batchId: 'b',
		eatBy: null,
		pastEatBy: false,
		gone: false,
		foodId: null,
		amount: null,
		unit: null,
		units: [],
		...over
	});

	it('maps foods, servings eaten of a cook and servings of a leftover', () => {
		expect(
			itemsFromEntries([
				entry({ kind: 'food', recipeId: null, foodId: 'f1', amount: 2, unit: 'each' }),
				entry({}),
				entry({ kind: 'leftover', servings: 1, cooked: null })
			])
		).toEqual([egg, granola(2), granola(1)]);
	});
});

describe('mealNutrition', () => {
	const food: FoodNutrition = {
		id: 'f1',
		kcalPer100g: 140,
		proteinPer100g: 12,
		carbsPer100g: 1,
		fatPer100g: 10,
		extras: {},
		units: { each: 50 }
	};
	const recipe = (partial: boolean): RecipeNutrition => ({
		perServing: { kcal: 80, proteinG: 2, carbsG: 10, fatG: 3 },
		counted: 1,
		total: partial ? 2 : 1,
		partial,
		estimated: 0
	});
	const foods = new Map([['f1', food]]);

	it('adds foods and recipe servings', () => {
		const total = mealNutrition([egg, granola()], new Map([['r1', recipe(false)]]), foods);
		expect(total.macros.kcal).toBeCloseTo(220);
		expect(total.partial).toBe(false);
	});

	it('is partial with an incomplete recipe or a unit without a weight', () => {
		expect(mealNutrition([granola()], new Map([['r1', recipe(true)]]), foods).partial).toBe(true);
		const slice: MealItemInput = { kind: 'food', foodId: 'f1', amount: 1, unit: 'slice' };
		expect(mealNutrition([slice], new Map(), foods)).toMatchObject({
			partial: true,
			macros: { kcal: 0 }
		});
	});
});
