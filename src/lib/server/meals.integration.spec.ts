// Runs against a real Postgres: the Neon `dev` branch, through TEST_DATABASE_URL. Never production.
// Skipped when the variable is unset (CI does not set it).
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { eq, inArray } from 'drizzle-orm';
import { buildGroceryList } from '$lib/domain/grocery';
import type { MealItemInput } from '$lib/domain/meals';
import { parseRecipeForm } from '$lib/domain/recipe-form';
import { createDb } from './db';
import {
	foodLog,
	foods,
	leftoverBatches,
	mealPlans,
	plannedMeals,
	recipes,
	savedMeals
} from './db/schema';
import { makeFoodStore } from './foods';
import { makeGroceryStore } from './grocery';
import { makeMealStore } from './meals';
import { makeNutritionStore } from './nutrition';
import { makePlanStore } from './plan';
import { makeRecipeStore } from './recipes';

try {
	process.loadEnvFile('.env');
} catch {
	// No .env file: rely on the real environment.
}

const url = process.env.TEST_DATABASE_URL;
const run = `it-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const alice = `${run}-alice`;
const bob = `${run}-bob`;
const carol = `${run}-carol`;
const users = [alice, bob, carol];

// Weeks far from real data: Mon 2030-04-01 and Mon 2030-04-08.
const MON = '2030-04-01';
const TUE = '2030-04-02';

const per100 = { kcalPer100g: 100, proteinPer100g: 10, carbsPer100g: 10, fatPer100g: 1 };

describe.skipIf(!url)('saved meals (Neon dev branch)', () => {
	const db = createDb(url ?? '');
	const meals = makeMealStore(db);
	const grocery = makeGroceryStore(db);
	const plan = makePlanStore(db);
	const nutrition = makeNutritionStore(db);
	const foodStore = makeFoodStore(db);
	const recipeStore = makeRecipeStore(db);
	let egg = '';
	let bread = '';
	let granola = '';
	let bobFood = '';
	let bobRecipe = '';

	const newFood = (userId: string, name: string, unit = 'each') =>
		foodStore.create(userId, { ...per100, name: `${name} ${run}`, units: [{ unit, grams: 50 }] });
	const newRecipe = (userId: string, title: string) => {
		const data = new FormData();
		data.set('title', `${title} ${run}`);
		data.set('servings', '8');
		const parsed = parseRecipeForm(data);
		if (!parsed.ok) throw new Error('test recipe is invalid');
		return recipeStore.create(userId, parsed.value);
	};
	const food = (foodId: string, amount = 1, unit = 'each'): MealItemInput => ({
		kind: 'food',
		foodId,
		amount,
		unit
	});
	const recipe = (recipeId: string, servings = 1): MealItemInput => ({
		kind: 'recipe',
		recipeId,
		servings
	});
	const save = async (name: string, items: MealItemInput[], userId = alice) => {
		const result = await meals.create(userId, { name, items });
		if (!result.ok) throw new Error(`save failed: ${result.reason}`);
		return result.value;
	};
	const clearPlan = async () => {
		const plans = db
			.select({ id: mealPlans.id })
			.from(mealPlans)
			.where(inArray(mealPlans.userId, users));
		await db.delete(plannedMeals).where(inArray(plannedMeals.planId, plans));
		await db.delete(leftoverBatches).where(inArray(leftoverBatches.userId, users));
		await db.delete(mealPlans).where(inArray(mealPlans.userId, users));
	};
	/** Cooks granola on Monday dinner with `spare` servings free; returns the batch id. */
	const cookGranola = async (spare: number) => {
		const cook = await plan.addCook(alice, {
			date: MON,
			slot: 'dinner',
			recipeId: granola,
			cooked: spare + 1,
			eaten: 1
		});
		if (!cook.ok) throw new Error('cook failed');
		const entry = (await plan.getWeek(alice, MON)).find((e) => e.id === cook.value);
		return entry?.batchId as string;
	};
	const free = async (batchId: string) =>
		(
			await db
				.select({ free: leftoverBatches.servingsRemaining })
				.from(leftoverBatches)
				.where(eq(leftoverBatches.id, batchId))
		)[0]?.free;
	const tuesday = async () => (await plan.getWeek(alice, MON)).filter((e) => e.date === TUE);
	const addTuesday = (mealId: string) =>
		plan.addMeal(alice, { mealId, date: TUE, slot: 'breakfast' });

	beforeAll(async () => {
		egg = await newFood(alice, 'Egg');
		bread = await newFood(alice, 'Bread', 'slice');
		granola = await newRecipe(alice, 'Granola');
		bobFood = await newFood(bob, 'Bob bar');
		bobRecipe = await newRecipe(bob, 'Bob soup');
	});

	beforeEach(clearPlan);

	afterAll(async () => {
		await clearPlan();
		await db.delete(foodLog).where(inArray(foodLog.userId, users));
		await db.delete(savedMeals).where(inArray(savedMeals.userId, users));
		await db.delete(recipes).where(inArray(recipes.userId, users));
		await db.delete(foods).where(inArray(foods.userId, users));
	});

	describe('meal store', () => {
		it('saves, reads and replaces a meal with its items in order', async () => {
			const id = await save('Usual', [food(egg, 2), recipe(granola), food(bread, 1, 'slice')]);
			expect(await meals.get(alice, id)).toEqual({
				id,
				name: 'Usual',
				items: [
					{
						kind: 'food',
						foodId: egg,
						name: `Egg ${run}`,
						amount: 2,
						unit: 'each',
						units: expect.arrayContaining(['g', 'each'])
					},
					{ kind: 'recipe', recipeId: granola, name: `Granola ${run}`, servings: 1 },
					expect.objectContaining({ foodId: bread, unit: 'slice' })
				]
			});
			const items = [food(bread, 2, 'slice'), food(egg, 3)];
			expect(await meals.update(alice, id, { name: 'Usual 2', items })).toMatchObject({ ok: true });
			const changed = await meals.get(alice, id);
			expect(changed?.name).toBe('Usual 2');
			expect(changed?.items.map((i) => i.kind === 'food' && [i.foodId, i.amount])).toEqual([
				[bread, 2],
				[egg, 3]
			]);
		});

		it('refuses foods, recipes and units the user cannot use, at their rows', async () => {
			const items = [food(egg), food(bobFood), recipe(bobRecipe), food(egg, 1, 'slice')];
			expect(await meals.create(alice, { name: 'X', items })).toEqual({
				ok: false,
				reason: 'bad_items',
				itemErrors: {
					1: { item: expect.any(String) },
					2: { item: expect.any(String) },
					3: { unit: expect.any(String) }
				}
			});
		});

		it('hides a meal from other users', async () => {
			const id = await save('Private', [food(egg)]);
			expect(await meals.get(bob, id)).toBeNull();
			expect((await meals.list(bob)).some((m) => m.id === id)).toBe(false);
			expect(await meals.update(bob, id, { name: 'Mine', items: [food(bobFood)] })).toEqual({
				ok: false,
				reason: 'not_found'
			});
			expect(await meals.remove(bob, id)).toBe(false);
			expect(await plan.addMeal(bob, { mealId: id, date: TUE, slot: 'lunch' })).toEqual({
				ok: false,
				reason: 'not_found'
			});
			expect(
				await nutrition.logMeal(bob, { kind: 'meal', mealId: id, date: TUE, slot: null })
			).toEqual({ ok: false, reason: 'not_found' });
			expect((await meals.get(alice, id))?.name).toBe('Private');
			expect(await meals.remove(alice, id)).toBe(true);
			expect(await meals.get(alice, id)).toBeNull();
		});

		it('stops at 100 meals', async () => {
			const own = await newFood(carol, 'Oats');
			await db
				.insert(savedMeals)
				.values(Array.from({ length: 99 }, (_, i) => ({ userId: carol, name: `M${i}` })));
			const both = await Promise.all(
				['Last', 'Too late'].map((name) => meals.create(carol, { name, items: [food(own)] }))
			);
			expect(both.filter((r) => r.ok)).toHaveLength(1);
			expect(both).toContainEqual({ ok: false, reason: 'too_many' });
			expect(await meals.create(carol, { name: 'Over', items: [food(own)] })).toEqual({
				ok: false,
				reason: 'too_many'
			});
			expect(await meals.list(carol)).toHaveLength(100);
		});

		it('loses only the deleted food or recipe, which count their meals first', async () => {
			const ham = await newFood(alice, 'Ham');
			const soup = await newRecipe(alice, 'Soup');
			const id = await save('Lunch', [food(ham), food(ham, 2), recipe(soup), food(egg)]);
			expect(await foodStore.usage(alice, ham)).toMatchObject({ savedMeals: 1 });
			expect((await recipeStore.get(alice, soup))?.savedMealCount).toBe(1);
			expect(await foodStore.remove(alice, ham)).toBe(true);
			expect(await recipeStore.remove(alice, soup)).toBe(true);
			expect((await meals.get(alice, id))?.items).toEqual([
				expect.objectContaining({ foodId: egg })
			]);
		});
	});

	describe('adding to the plan', () => {
		it('adds foods as separate entries after those already there', async () => {
			const id = await save('Usual', [food(egg, 2), food(bread, 1, 'slice')]);
			expect(await addTuesday(id)).toEqual({ ok: true });
			expect(await addTuesday(id)).toEqual({ ok: true });
			const entries = await tuesday();
			expect(entries.map((e) => [e.kind, e.foodId, e.amount, e.unit])).toEqual([
				['food', egg, 2, 'each'],
				['food', bread, 1, 'slice'],
				['food', egg, 2, 'each'],
				['food', bread, 1, 'slice']
			]);
			// The grocery list counts both adds of each food.
			const week = await grocery.getWeek(alice, MON);
			const items = buildGroceryList(week.sources);
			expect(items.map((i) => [i.name, i.amounts])).toEqual(
				expect.arrayContaining([
					[`Egg ${run}`, [{ unit: 'each', quantity: 4 }]],
					[`Bread ${run}`, [{ unit: 'slice', quantity: 2 }]]
				])
			);
			// Editing and deleting the meal leaves the plan alone.
			await meals.update(alice, id, { name: 'Usual', items: [food(egg, 9)] });
			await meals.remove(alice, id);
			expect(await tuesday()).toEqual(entries);
		});

		it('lets one item be removed for the day, keeping the rest and the meal', async () => {
			const id = await save('Usual', [food(egg, 2), food(bread, 1, 'slice')]);
			await addTuesday(id);
			const slice = (await tuesday()).find((e) => e.foodId === bread);
			expect(await plan.removeEntry(alice, slice?.id ?? '')).toEqual({ ok: true });
			expect((await tuesday()).map((e) => e.foodId)).toEqual([egg]);
			expect((await meals.get(alice, id))?.items).toHaveLength(2);
		});

		it('draws free leftovers', async () => {
			const batchId = await cookGranola(3);
			const id = await save('Granola bowl', [recipe(granola), food(egg)]);
			expect(await addTuesday(id)).toEqual({ ok: true });
			expect(await free(batchId)).toBe(2);
			expect(await tuesday()).toEqual([
				expect.objectContaining({ kind: 'leftover', servings: 1, batchId }),
				expect.objectContaining({ kind: 'food', foodId: egg })
			]);
		});

		it('cooks exactly the servings when no batch covers them', async () => {
			const batchId = await cookGranola(1);
			const id = await save('Two bowls', [recipe(granola, 2)]);
			expect(await addTuesday(id)).toEqual({ ok: true });
			expect(await tuesday()).toEqual([
				expect.objectContaining({ kind: 'cook', servings: 2, cooked: 2 })
			]);
			expect(await free(batchId)).toBe(1);
		});

		it('ignores a batch that was thrown out', async () => {
			const batchId = await cookGranola(3);
			await plan.throwOut(alice, batchId);
			await addTuesday(await save('Bowl', [recipe(granola)]));
			expect((await tuesday())[0]).toMatchObject({ kind: 'cook' });
		});

		it('adds nothing when a food lost its unit, and names it', async () => {
			const bar = await newFood(alice, 'Protein bar', 'bar');
			const id = await save('Snack', [food(egg), food(bar, 1, 'bar')]);
			await foodStore.update(alice, bar, {
				...per100,
				name: `Protein bar ${run}`,
				extras: {},
				servingGrams: null,
				servingName: null,
				units: []
			});
			const refused = { ok: false, reason: 'bad_unit', item: `Protein bar ${run}` };
			expect(await addTuesday(id)).toEqual(refused);
			expect(await tuesday()).toEqual([]);
			expect(
				await nutrition.logMeal(alice, { kind: 'meal', mealId: id, date: TUE, slot: null })
			).toEqual(refused);
			expect(await nutrition.logsForWeek(alice, MON)).toEqual([]);
		});

		it('refuses a meal with no items', async () => {
			const only = await newFood(alice, 'Only');
			const id = await save('Emptied', [food(only)]);
			await foodStore.remove(alice, only);
			expect((await meals.get(alice, id))?.items).toEqual([]);
			expect(await addTuesday(id)).toEqual({ ok: false, reason: 'empty' });
		});

		it('never over-draws a batch, and a lost draw leaves nothing half added', async () => {
			const id = await save('Race', [food(egg), recipe(granola)]);
			for (let round = 0; round < 4; round++) {
				await clearPlan();
				const batchId = await cookGranola(1);
				const results = await Promise.all([addTuesday(id), addTuesday(id), addTuesday(id)]);
				expect(results).toEqual([{ ok: true }, { ok: true }, { ok: true }]);
				expect(await free(batchId)).toBe(0);
				const kinds = (await tuesday()).map((e) => e.kind).sort();
				// Each add planned its egg once, however often it had to start over.
				expect(kinds).toEqual(['cook', 'cook', 'food', 'food', 'food', 'leftover']);
			}
		});
	});

	describe('logging', () => {
		it('logs one entry per item in order and leaves leftovers alone', async () => {
			const batchId = await cookGranola(3);
			const id = await save('Usual', [food(egg, 2), food(bread, 1, 'slice'), recipe(granola)]);
			expect(
				await nutrition.logMeal(alice, { kind: 'meal', mealId: id, date: TUE, slot: 'breakfast' })
			).toEqual({ ok: true });
			const logs = await nutrition.logsForWeek(alice, MON);
			expect(logs.map((l) => [l.label, l.slot, l.macros.kcal])).toEqual([
				[`Egg ${run} · 2 each`, 'breakfast', 100],
				[`Bread ${run} · 1 slice`, 'breakfast', 50],
				[`Granola ${run} · 1 serving`, 'breakfast', 0]
			]);
			expect(await free(batchId)).toBe(3);
			await nutrition.removeLog(alice, logs[0].id);
			expect(await nutrition.logsForWeek(alice, MON)).toHaveLength(2);
		});

		it('totals meals from current foods', async () => {
			const ham = await newFood(alice, 'Ham');
			const id = await save('Total', [food(ham, 2), food(bread, 1, 'slice')]);
			const total = async () => {
				const meal = await meals.get(alice, id);
				return (await nutrition.mealOptions(alice, meal ? [meal] : []))[0];
			};
			expect(await total()).toMatchObject({ kcal: 150, partial: false });
			await foodStore.update(alice, ham, {
				...per100,
				kcalPer100g: 200,
				name: `Ham ${run}`,
				extras: {},
				servingGrams: null,
				servingName: null,
				units: [{ unit: 'each', grams: 50 }]
			});
			expect(await total()).toMatchObject({ kcal: 250, partial: false });
		});
	});
});
