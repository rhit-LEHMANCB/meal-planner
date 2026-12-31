// Runs against a real Postgres: the Neon `dev` branch, through TEST_DATABASE_URL. Never production.
// Skipped when the variable is unset (CI does not set it).
import { afterAll, describe, expect, it } from 'vitest';
import { eq, inArray } from 'drizzle-orm';
import { foodToFormValues, parseFoodForm } from '$lib/domain/food-form';
import { parseRecipeForm } from '$lib/domain/recipe-form';
import { createDb } from './db';
import { foodLog, foods, mealPlans, plannedMeals, recipeIngredients, recipes } from './db/schema';
import { makeFoodStore } from './foods';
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
const MON = '2030-04-01';

/** A food from the real form parser, as the pages post it. */
const barInput = (fields: Record<string, string> = {}, units: [string, string][] = []) => {
	const data = new FormData();
	for (const [k, v] of Object.entries({
		name: `Protein bar ${run}`,
		mode: 'serving',
		servingGrams: '60',
		servingName: '1 bar',
		kcal: '230',
		proteinG: '20',
		carbsG: '25',
		fatG: '8',
		sodiumMg: '300',
		...fields
	}))
		data.set(k, v);
	for (const [n, g] of units) {
		data.append('unitName', n);
		data.append('unitGrams', g);
	}
	const r = parseFoodForm(data);
	if (!r.ok) throw new Error(`invalid food: ${JSON.stringify(r.errors)}`);
	return r.value;
};

describe.skipIf(!url)('my foods (Neon dev branch)', () => {
	const db = createDb(url ?? '');
	const store = makeFoodStore(db);
	const plan = makePlanStore(db);
	const recipeStore = makeRecipeStore(db);
	const nutrition = makeNutritionStore(db);

	afterAll(async () => {
		const users = [alice, bob];
		const plans = db
			.select({ id: mealPlans.id })
			.from(mealPlans)
			.where(inArray(mealPlans.userId, users));
		await db.delete(foodLog).where(inArray(foodLog.userId, users));
		await db.delete(plannedMeals).where(inArray(plannedMeals.planId, plans));
		await db.delete(mealPlans).where(inArray(mealPlans.userId, users));
		await db.delete(recipes).where(inArray(recipes.userId, users));
		await db.delete(foods).where(inArray(foods.userId, users));
	});

	it('creates a labelled food with its units and reads it back in full', async () => {
		const id = await store.create(alice, barInput({}, [['box', '360']]));
		const food = await store.getFull(alice, id);
		expect(food).toMatchObject({
			own: true,
			servingGrams: 60,
			servingName: 'bar',
			kcalPer100g: 383.33,
			units: [
				{ unit: 'bar', grams: 60 },
				{ unit: 'box', grams: 360 }
			]
		});
		expect(food?.extras.sodiumMg).toBe(500);
		expect(food?.extras.fiberG).toBeNull();
		expect((await store.listOwn(alice)).map((f) => f.id)).toContain(id);
		expect(await store.listOwn(bob)).toEqual([]);
		expect((await store.nutritionFor(alice, [id])).get(id)?.extras?.sodiumMg).toBe(500);
	});

	it('keeps a "2/3 cup" serving and its cup when reopened and saved unchanged', async () => {
		const input = barInput({ name: `Granola ${run}`, servingName: '2/3 cup', servingGrams: '55' });
		const id = await store.create(alice, input);
		const saved = await store.getFull(alice, id);
		expect(saved).toMatchObject({
			servingName: '2/3 cup',
			servingGrams: 55,
			units: [{ unit: 'cup', grams: 82.5 }]
		});
		const values = foodToFormValues(saved!);
		expect(values).toMatchObject({ servingName: '2/3 cup', units: [] });
		const again = barInput({
			...(values.values as Record<string, string>),
			name: values.name,
			servingName: values.servingName,
			servingGrams: values.servingGrams
		});
		expect(await store.update(alice, id, again)).toBe(true);
		expect(await store.getFull(alice, id)).toEqual(saved);
	});

	it('updates fields and replaces units; only the owner can', async () => {
		const id = await store.create(alice, barInput({ name: `Granola ${run}` }));
		expect(await store.update(bob, id, barInput({ name: 'hacked' }))).toBe(false);
		expect(
			await store.update(
				alice,
				id,
				barInput({ name: `Granola ${run}`, kcal: '200', servingName: '' }, [['cup', '120']])
			)
		).toBe(true);
		const food = await store.getFull(alice, id);
		expect(food?.kcalPer100g).toBeCloseTo(333.33, 2);
		expect(food?.units).toEqual([{ unit: 'cup', grams: 120 }]);
		expect(await store.getFull(bob, id)).toBeNull();
	});

	it('editing calories changes recipe totals but not earlier log entries', async () => {
		const id = await store.create(
			alice,
			barInput({
				name: `Granola kcal ${run}`,
				mode: 'per100',
				servingGrams: '',
				servingName: '',
				kcal: '450',
				proteinG: '10',
				carbsG: '60',
				fatG: '15',
				sodiumMg: ''
			})
		);
		const data = new FormData();
		data.set('title', `Granola bowl ${run}`);
		data.set('servings', '1');
		for (const [k, v] of Object.entries({
			ingredientRaw: '',
			ingredientAmount: '100',
			ingredientUnit: 'g',
			ingredientName: 'granola',
			ingredientNote: '',
			ingredientFoodId: id,
			ingredientFoodName: '',
			ingredientGrams: ''
		}))
			data.append(k, v);
		const parsed = parseRecipeForm(data);
		if (!parsed.ok) throw new Error('bad recipe');
		const recipeId = await recipeStore.create(alice, parsed.value);
		await nutrition.log(alice, {
			kind: 'food',
			foodId: id,
			amount: 100,
			unit: 'g',
			date: '2030-04-08',
			slot: null
		});

		const kcal = async () =>
			(await nutrition.recipesNutrition(alice, [recipeId])).recipes.get(recipeId)!.perServing.kcal;
		expect(await kcal()).toBe(450);
		await store.update(
			alice,
			id,
			barInput({
				name: `Granola kcal ${run}`,
				mode: 'per100',
				servingGrams: '',
				servingName: '',
				kcal: '420',
				proteinG: '10',
				carbsG: '60',
				fatG: '15',
				sodiumMg: ''
			})
		);
		expect(await kcal()).toBe(420);
		const [logged] = await nutrition.logsForWeek(alice, '2030-04-08');
		expect(logged.macros.kcal).toBe(450);
	});

	it('copies a shared food independently, and never edits or deletes a shared food', async () => {
		const [broccoli] = await store.search(alice, 'broccoli raw');
		const copyId = await store.copy(alice, broccoli.id);
		const copy = await store.getFull(alice, copyId!);
		const original = await store.getFull(alice, broccoli.id);
		expect(copy).toMatchObject({ own: true, name: `${original!.name} (copy)` });
		expect(copy?.extras.fiberG).toBe(original?.extras.fiberG);
		expect(copy?.units).toEqual(original?.units);
		expect(await store.update(alice, broccoli.id, barInput())).toBe(false);
		expect(await store.remove(alice, broccoli.id)).toBe(false);
		expect(
			await store.copy(bob, await store.create(alice, barInput({ name: `Secret ${run}` })))
		).toBeNull();
	});

	it('plans a new food in its own unit, logs it with extras, and keeps the log after delete', async () => {
		const added = await plan.addFood(alice, {
			date: MON,
			slot: 'snack',
			foodId: null,
			newFood: barInput({ name: `Bar to delete ${run}` }),
			amount: 1,
			unit: 'bar'
		});
		expect(added.ok).toBe(true);
		const entry = (await plan.getWeek(alice, MON)).find((e) => added.ok && e.id === added.value)!;
		const foodId = entry.foodId!;

		const recipeData = new FormData();
		recipeData.set('title', `Bar crumble ${run}`);
		recipeData.set('servings', '2');
		for (const [k, v] of Object.entries({
			ingredientRaw: '',
			ingredientAmount: '2',
			ingredientUnit: 'bar',
			ingredientName: 'protein bar',
			ingredientNote: '',
			ingredientFoodId: foodId,
			ingredientFoodName: '',
			ingredientGrams: ''
		}))
			recipeData.append(k, v);
		const parsed = parseRecipeForm(recipeData);
		if (!parsed.ok) throw new Error('bad recipe');
		const recipeId = await recipeStore.create(alice, parsed.value);

		const recipeNumbers = (await nutrition.recipesNutrition(alice, [recipeId])).recipes.get(
			recipeId
		)!;
		expect(recipeNumbers.perServing.extras?.sodiumMg?.value).toBeCloseTo(300, 5);

		await nutrition.log(alice, {
			kind: 'food',
			foodId,
			amount: 1,
			unit: 'bar',
			date: MON,
			slot: null
		});
		const [logged] = await nutrition.logsForWeek(alice, MON);
		expect(logged.macros.kcal).toBe(230);
		expect(logged.macros.extras?.sodiumMg).toEqual({ value: 300, partial: false });
		expect(logged.macros.extras?.fiberG).toBeUndefined();

		expect(await store.usage(alice, foodId)).toEqual({
			recipeRows: 1,
			plannedEntries: 1,
			savedMeals: 0,
			logEntries: 1
		});
		expect(await store.remove(bob, foodId)).toBe(false);
		expect(await store.remove(alice, foodId)).toBe(true);

		expect(await store.getFull(alice, foodId)).toBeNull();
		expect((await plan.getWeek(alice, MON)).some((e) => e.id === entry.id)).toBe(false);
		const [row] = await db
			.select({ foodId: recipeIngredients.foodId, quantity: recipeIngredients.quantity })
			.from(recipeIngredients)
			.where(eq(recipeIngredients.recipeId, recipeId));
		expect(row).toEqual({ foodId: null, quantity: '2.000' });
		const [after] = await nutrition.logsForWeek(alice, MON);
		expect(after.macros.kcal).toBe(230);
		expect(after.macros.extras?.sodiumMg?.value).toBe(300);
	});
});
