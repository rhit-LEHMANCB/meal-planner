import { and, asc, eq, gte, inArray, lte, sql } from 'drizzle-orm';
import { formatAmount } from '$lib/domain/ingredient-line';
import {
	amountGrams,
	DEFAULT_GOALS,
	entryNutrition,
	macrosForGrams,
	recipeNutrition,
	scaleMacros,
	type EntryNutrition,
	type FoodNutrition,
	type Macros,
	type NutritionGoals,
	type RecipeNutrition
} from '$lib/domain/nutrition';
import { mealNutrition, type Meal, type MealItemInput, type MealOption } from '$lib/domain/meals';
import type { LogInput } from '$lib/domain/nutrition-form';
import { EXTRA_KEYS, type ExtraTotals } from '$lib/domain/nutrients';
import { addDays, type PlanEntry, type Slot } from '$lib/domain/plan';
import { offeredUnits } from '$lib/domain/units';
import { getDb, type Db } from './db';
import { foodLog, nutritionGoals, recipeIngredients, recipes } from './db/schema';
import { makeFoodStore } from './foods';
import { makeMealStore } from './meals';

export interface LogEntry {
	id: string;
	date: string;
	slot: Slot | null;
	label: string;
	macros: Macros;
}

export type LogResult =
	{ ok: true } | { ok: false; reason: 'not_found' | 'bad_unit' | 'too_large' };

type SingleLogInput = Exclude<LogInput, { kind: 'meal' }>;
type MealLogInput = Extract<LogInput, { kind: 'meal' }>;

export type LogMealResult =
	| { ok: true }
	| { ok: false; reason: 'not_found' | 'empty' }
	| { ok: false; reason: 'not_found' | 'bad_unit' | 'too_large'; item: string };

/** `food_log` numbers are numeric(8,2). */
const LOG_MAX = 999999;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const decimal2 = (n: number) => String(Math.round(n * 100) / 100);

/**
 * Nutrition for planned meals, the food log and daily goals. Every method takes the owner's id:
 * recipes are read only when `recipes.user_id` matches, foods only when visible to the user, and
 * log entries and goals only for the user's own rows. Anything else looks like it does not exist.
 * Planned numbers are computed from current data; log entries store theirs when logged.
 */
export const makeNutritionStore = (db: Db) => {
	const foodStore = makeFoodStore(db);
	const mealStore = makeMealStore(db);

	/** Nutrition per serving for the user's own recipes among `ids` (two queries plus foods). */
	const recipesNutrition = async (
		userId: string,
		ids: string[]
	): Promise<{
		recipes: Map<string, RecipeNutrition & { title: string }>;
		foods: Map<string, FoodNutrition>;
	}> => {
		const unique = [...new Set(ids)].filter((id) => UUID.test(id));
		const owned = unique.length
			? await db
					.select({ id: recipes.id, title: recipes.title, servings: recipes.servings })
					.from(recipes)
					.where(and(inArray(recipes.id, unique), eq(recipes.userId, userId)))
			: [];
		const rows = owned.length
			? await db
					.select({
						recipeId: recipeIngredients.recipeId,
						name: recipeIngredients.name,
						quantity: recipeIngredients.quantity,
						unit: recipeIngredients.unit,
						note: recipeIngredients.note,
						foodId: recipeIngredients.foodId,
						grams: recipeIngredients.grams,
						gramsSource: recipeIngredients.gramsSource
					})
					.from(recipeIngredients)
					.where(
						inArray(
							recipeIngredients.recipeId,
							owned.map((r) => r.id)
						)
					)
			: [];
		const foodsById = await foodStore.nutritionFor(
			userId,
			rows.flatMap((r) => (r.foodId ? [r.foodId] : []))
		);
		const map = new Map<string, RecipeNutrition & { title: string }>();
		for (const recipe of owned) {
			const own = rows
				.filter((r) => r.recipeId === recipe.id)
				.map((r) => ({
					name: r.name,
					quantity: r.quantity === null ? null : Number(r.quantity),
					unit: r.unit,
					note: r.note,
					foodId: r.foodId,
					grams: r.grams === null ? null : Number(r.grams),
					gramsSource: r.gramsSource
				}));
			map.set(recipe.id, {
				title: recipe.title,
				...recipeNutrition(own, foodsById, recipe.servings)
			});
		}
		return { recipes: map, foods: foodsById };
	};

	/** The `food_log` columns for each item, or why it cannot be logged. Same order as `items`. */
	const logRows = async (userId: string, items: MealItemInput[]) => {
		const foodIds = items.flatMap((i) => (i.kind === 'food' ? [i.foodId] : []));
		const [foodsById, named, { recipes: byRecipe }] = await Promise.all([
			foodStore.nutritionFor(userId, foodIds),
			foodStore.getMany(userId, foodIds),
			recipesNutrition(
				userId,
				items.flatMap((i) => (i.kind === 'recipe' ? [i.recipeId] : []))
			)
		]);
		const names = new Map(named.map((f) => [f.id, f.name]));

		return items.map((item) => {
			let row: { label: string; recipeId: string | null; foodId: string | null; servings: number };
			let macros: Macros;
			if (item.kind === 'food') {
				const food = foodsById.get(item.foodId);
				if (!food) return { ok: false as const, reason: 'not_found' as const };
				const { amount, unit } = item;
				const grams = offeredUnits(Object.keys(food.units)).includes(unit)
					? amountGrams(amount, unit, food)
					: null;
				if (grams === null || !Number.isFinite(grams))
					return { ok: false as const, reason: 'bad_unit' as const };
				row = {
					label: `${names.get(food.id) ?? 'Food'} · ${formatAmount(amount)} ${unit}`,
					recipeId: null,
					foodId: food.id,
					servings: 1
				};
				macros = macrosForGrams(food, grams);
			} else {
				const { recipeId, servings } = item;
				const recipe = byRecipe.get(recipeId);
				if (!recipe) return { ok: false as const, reason: 'not_found' as const };
				row = {
					label: `${recipe.title} · ${formatAmount(servings)} ${servings === 1 ? 'serving' : 'servings'}`,
					recipeId,
					foodId: null,
					servings
				};
				macros = scaleMacros(recipe.perServing, servings);
			}
			const numbers = [
				macros.kcal,
				macros.proteinG,
				macros.carbsG,
				macros.fatG,
				...EXTRA_KEYS.flatMap((k) => (macros.extras?.[k] ? [macros.extras[k]!.value] : []))
			];
			if (!numbers.every((v) => Number.isFinite(v) && v <= LOG_MAX))
				return { ok: false as const, reason: 'too_large' as const };
			return {
				ok: true as const,
				values: {
					...row,
					servings: decimal2(row.servings),
					kcal: decimal2(macros.kcal),
					proteinG: decimal2(macros.proteinG),
					carbsG: decimal2(macros.carbsG),
					fatG: decimal2(macros.fatG),
					...Object.fromEntries(
						EXTRA_KEYS.map((k) => {
							const extra = macros.extras?.[k];
							return [k, extra ? String(Math.round(extra.value * 1000) / 1000) : null];
						})
					)
				}
			};
		});
	};

	return {
		recipesNutrition,

		/** Each planned entry's nutrition, for entries already loaded through the plan store. */
		async plannedNutrition(
			userId: string,
			entries: PlanEntry[]
		): Promise<{ date: string; nutrition: EntryNutrition }[]> {
			const { recipes: byRecipe } = await recipesNutrition(
				userId,
				entries.flatMap((e) => (e.recipeId ? [e.recipeId] : []))
			);
			const entryFoods = await foodStore.nutritionFor(
				userId,
				entries.flatMap((e) => (e.foodId ? [e.foodId] : []))
			);
			return entries.map((e) => ({
				date: e.date,
				nutrition: entryNutrition(e, byRecipe, entryFoods)
			}));
		},

		/** The user's log entries for the week starting `monday`, by date then the order logged. */
		async logsForWeek(userId: string, monday: string): Promise<LogEntry[]> {
			const rows = await db
				.select({
					id: foodLog.id,
					date: foodLog.date,
					slot: foodLog.slot,
					label: foodLog.label,
					kcal: foodLog.kcal,
					protein: foodLog.proteinG,
					carbs: foodLog.carbsG,
					fat: foodLog.fatG,
					...(Object.fromEntries(EXTRA_KEYS.map((k) => [k, foodLog[k]])) as {
						[K in (typeof EXTRA_KEYS)[number]]: (typeof foodLog)[K];
					})
				})
				.from(foodLog)
				.where(
					and(
						eq(foodLog.userId, userId),
						gte(foodLog.date, monday),
						lte(foodLog.date, addDays(monday, 6))
					)
				)
				.orderBy(asc(foodLog.date), asc(foodLog.loggedAt), asc(foodLog.id));
			return rows.map((r) => ({
				id: r.id,
				date: r.date,
				slot: r.slot,
				label: r.label,
				macros: {
					kcal: Number(r.kcal),
					proteinG: Number(r.protein),
					carbsG: Number(r.carbs),
					fatG: Number(r.fat),
					// Snapshotted extras; a null column is a nutrient the entry did not know.
					extras: Object.fromEntries(
						EXTRA_KEYS.flatMap((k) =>
							r[k] === null ? [] : [[k, { value: Number(r[k]), partial: false }]]
						)
					) as ExtraTotals
				}
			}));
		},

		/** Logs a food or a recipe with its numbers fixed now. Another user's item is not found. */
		async log(userId: string, input: SingleLogInput): Promise<LogResult> {
			const [row] = await logRows(userId, [input]);
			if (!row.ok) return { ok: false, reason: row.reason };
			await db
				.insert(foodLog)
				.values({ userId, date: input.date, slot: input.slot, ...row.values });
			return { ok: true };
		},

		/**
		 * Logs each item of a saved meal as its own entry, in order, or nothing when any item cannot
		 * be logged. Never touches the plan or leftovers.
		 */
		async logMeal(userId: string, input: MealLogInput): Promise<LogMealResult> {
			const { date, slot, mealId } = input;
			const meal = await mealStore.get(userId, mealId);
			if (!meal) return { ok: false, reason: 'not_found' };
			if (meal.items.length === 0) return { ok: false, reason: 'empty' };
			const rows = await logRows(userId, meal.items);
			const values = [];
			for (const [i, row] of rows.entries()) {
				if (!row.ok) return { ok: false, reason: row.reason, item: meal.items[i].name };
				values.push({
					userId,
					date,
					slot,
					...row.values,
					// One millisecond apart, so the day lists them in the meal's order.
					loggedAt: sql`now() + ${i} * interval '1 millisecond'`
				});
			}
			await db.insert(foodLog).values(values);
			return { ok: true };
		},

		/** Meals with their calories from current foods, for the pages that list them. */
		async mealOptions(userId: string, meals: Meal[]): Promise<MealOption[]> {
			const items = meals.flatMap((m) => m.items);
			const [{ recipes: byRecipe }, foodsById] = await Promise.all([
				recipesNutrition(
					userId,
					items.flatMap((i) => (i.kind === 'recipe' ? [i.recipeId] : []))
				),
				foodStore.nutritionFor(
					userId,
					items.flatMap((i) => (i.kind === 'food' ? [i.foodId] : []))
				)
			]);
			return meals.map((meal) => {
				const { macros, partial } = mealNutrition(meal.items, byRecipe, foodsById);
				return { ...meal, kcal: macros.kcal, partial };
			});
		},

		/** Deletes one of the user's log entries. False when there is no such entry of theirs. */
		async removeLog(userId: string, id: string): Promise<boolean> {
			if (!UUID.test(id)) return false;
			const deleted = await db
				.delete(foodLog)
				.where(and(eq(foodLog.id, id), eq(foodLog.userId, userId)))
				.returning({ id: foodLog.id });
			return deleted.length > 0;
		},

		/** The user's daily goals, or the defaults when they never saved any. */
		async getGoals(userId: string): Promise<NutritionGoals> {
			const [row] = await db
				.select({
					kcal: nutritionGoals.kcal,
					proteinG: nutritionGoals.proteinG,
					carbsG: nutritionGoals.carbsG,
					fatG: nutritionGoals.fatG
				})
				.from(nutritionGoals)
				.where(eq(nutritionGoals.userId, userId))
				.limit(1);
			return row ?? DEFAULT_GOALS;
		},

		async saveGoals(userId: string, goals: NutritionGoals): Promise<void> {
			await db
				.insert(nutritionGoals)
				.values({ userId, ...goals })
				.onConflictDoUpdate({ target: nutritionGoals.userId, set: goals });
		}
	};
};

export type NutritionStore = ReturnType<typeof makeNutritionStore>;

export const getNutritionStore = (): NutritionStore => makeNutritionStore(getDb());
