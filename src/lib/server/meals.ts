import { and, asc, count, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import { ITEM_GONE, type MealItemErrors } from '$lib/domain/meal-form';
import { MEAL_LIMITS, type Meal, type MealInput, type MealItem } from '$lib/domain/meals';
import { getDb, type Db } from './db';
import { PG, pgErrorCode } from './db/errors';
import { foods, recipes, savedMealItems, savedMeals } from './db/schema';
import { makeFoodStore } from './foods';

export type MealSaveResult =
	| { ok: true; value: string }
	| { ok: false; reason: 'not_found' }
	| { ok: false; reason: 'too_many' }
	| { ok: false; reason: 'bad_items'; itemErrors: MealItemErrors };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The only code that writes saved meals (deleting a food or recipe removes its items through the
 * foreign keys). Every method takes the owner's id and every query filters by it. Items may only
 * use foods the user can see and their own recipes. Someone else's meal looks like a missing one.
 */
export const makeMealStore = (db: Db) => {
	const foodStore = makeFoodStore(db);

	const owned = (userId: string, id: string) =>
		and(eq(savedMeals.id, id), eq(savedMeals.userId, userId));

	const load = async (userId: string, id?: string): Promise<Meal[]> => {
		const meals = await db
			.select({ id: savedMeals.id, name: savedMeals.name })
			.from(savedMeals)
			.where(id === undefined ? eq(savedMeals.userId, userId) : owned(userId, id))
			.orderBy(sql`lower(${savedMeals.name})`, asc(savedMeals.createdAt), asc(savedMeals.id));
		if (meals.length === 0) return [];
		const rows = await db
			.select({
				mealId: savedMealItems.mealId,
				foodId: foods.id,
				foodName: foods.name,
				quantity: savedMealItems.quantity,
				unit: savedMealItems.unit,
				recipeId: recipes.id,
				recipeTitle: recipes.title,
				servings: savedMealItems.servings
			})
			.from(savedMealItems)
			.leftJoin(
				foods,
				and(eq(foods.id, savedMealItems.foodId), or(eq(foods.userId, userId), isNull(foods.userId)))
			)
			.leftJoin(recipes, and(eq(recipes.id, savedMealItems.recipeId), eq(recipes.userId, userId)))
			.where(
				inArray(
					savedMealItems.mealId,
					meals.map((m) => m.id)
				)
			)
			.orderBy(asc(savedMealItems.position), asc(savedMealItems.id));
		const units = new Map(
			(
				await foodStore.getMany(
					userId,
					rows.flatMap((r) => (r.foodId ? [r.foodId] : []))
				)
			).map((f) => [f.id, f.units])
		);
		const byMeal = new Map<string, MealItem[]>(meals.map((m) => [m.id, []]));
		for (const r of rows) {
			const items = byMeal.get(r.mealId);
			if (r.foodId !== null) {
				items?.push({
					kind: 'food',
					foodId: r.foodId,
					name: r.foodName ?? '',
					amount: Number(r.quantity),
					unit: r.unit ?? 'g',
					units: units.get(r.foodId) ?? ['g']
				});
			} else if (r.recipeId !== null) {
				items?.push({
					kind: 'recipe',
					recipeId: r.recipeId,
					name: r.recipeTitle ?? '',
					servings: r.servings ?? 1
				});
			}
		}
		return meals.map((m) => ({ ...m, items: byMeal.get(m.id) ?? [] }));
	};

	/** Errors for items whose food, unit or recipe the user cannot use. */
	const checkItems = async (userId: string, input: MealInput): Promise<MealItemErrors> => {
		const foodIds = input.items.flatMap((i) => (i.kind === 'food' ? [i.foodId] : []));
		const recipeIds = input.items.flatMap((i) =>
			i.kind === 'recipe' && UUID.test(i.recipeId) ? [i.recipeId] : []
		);
		const [visible, own] = await Promise.all([
			foodStore.getMany(userId, foodIds),
			recipeIds.length
				? db
						.select({ id: recipes.id })
						.from(recipes)
						.where(and(inArray(recipes.id, recipeIds), eq(recipes.userId, userId)))
				: []
		]);
		const units = new Map(visible.map((f) => [f.id, f.units]));
		const ownIds = new Set(own.map((r) => r.id));
		const errors: MealItemErrors = {};
		input.items.forEach((item, i) => {
			if (item.kind === 'recipe') {
				if (!ownIds.has(item.recipeId)) errors[i] = { item: ITEM_GONE };
				return;
			}
			const offered = units.get(item.foodId);
			if (!offered) errors[i] = { item: ITEM_GONE };
			else if (!offered.includes(item.unit))
				errors[i] = { unit: 'Choose one of this food’s units.' };
		});
		return errors;
	};

	const itemRows = (mealId: string, input: MealInput) =>
		input.items.map((item, position) =>
			item.kind === 'food'
				? { mealId, position, foodId: item.foodId, quantity: String(item.amount), unit: item.unit }
				: { mealId, position, recipeId: item.recipeId, servings: item.servings }
		);

	const countMeals = async (userId: string) =>
		(await db.select({ n: count() }).from(savedMeals).where(eq(savedMeals.userId, userId)))[0]?.n ??
		0;

	return {
		/** The user's meals by name, each with its items in order. */
		list: (userId: string): Promise<Meal[]> => load(userId),

		async get(userId: string, id: string): Promise<Meal | null> {
			if (!UUID.test(id)) return null;
			return (await load(userId, id))[0] ?? null;
		},

		/** Saves a meal and its items in one batch. The value is the new id. */
		async create(userId: string, input: MealInput): Promise<MealSaveResult> {
			if ((await countMeals(userId)) >= MEAL_LIMITS.mealsMax)
				return { ok: false, reason: 'too_many' };
			const itemErrors = await checkItems(userId, input);
			if (Object.keys(itemErrors).length > 0) return { ok: false, reason: 'bad_items', itemErrors };
			const id = crypto.randomUUID();
			try {
				await db.batch([
					// One create per user at a time, so two at once cannot both see room for the last meal.
					db.execute(
						sql`select pg_advisory_xact_lock(hashtextextended(${`saved_meals:${userId}`}, 0))`
					),
					// The cap is checked again here. Over it no meal is inserted, and the items then fail
					// their foreign key, which undoes the batch.
					db.execute(sql`
						insert into "saved_meals" ("id", "user_id", "name")
						select ${id}, ${userId}, ${input.name}
						where (select count(*) from "saved_meals" m where m."user_id" = ${userId}) < ${MEAL_LIMITS.mealsMax}`),
					db.insert(savedMealItems).values(itemRows(id, input))
				]);
			} catch (error) {
				if (pgErrorCode(error) !== PG.foreignKeyViolation) throw error;
				// Either the cap was reached or a food or recipe was deleted meanwhile.
				if ((await countMeals(userId)) >= MEAL_LIMITS.mealsMax)
					return { ok: false, reason: 'too_many' };
				return { ok: false, reason: 'bad_items', itemErrors: await checkItems(userId, input) };
			}
			return { ok: true, value: id };
		},

		/** Replaces a meal's name and items in one batch. */
		async update(userId: string, id: string, input: MealInput): Promise<MealSaveResult> {
			// Ownership never changes, so checking first and then writing in one batch is safe.
			if (!(await this.exists(userId, id))) return { ok: false, reason: 'not_found' };
			const itemErrors = await checkItems(userId, input);
			if (Object.keys(itemErrors).length > 0) return { ok: false, reason: 'bad_items', itemErrors };
			try {
				await db.batch([
					// First, so its row lock makes two saves of the same meal run one after the other.
					db.update(savedMeals).set({ name: input.name }).where(owned(userId, id)),
					db.delete(savedMealItems).where(eq(savedMealItems.mealId, id)),
					db.insert(savedMealItems).values(itemRows(id, input))
				]);
			} catch (error) {
				if (pgErrorCode(error) !== PG.foreignKeyViolation) throw error;
				if (!(await this.exists(userId, id))) return { ok: false, reason: 'not_found' };
				return { ok: false, reason: 'bad_items', itemErrors: await checkItems(userId, input) };
			}
			return { ok: true, value: id };
		},

		async exists(userId: string, id: string): Promise<boolean> {
			if (!UUID.test(id)) return false;
			const rows = await db
				.select({ id: savedMeals.id })
				.from(savedMeals)
				.where(owned(userId, id))
				.limit(1);
			return rows.length > 0;
		},

		/** Deletes a meal and its items. False when there is no such meal of theirs. */
		async remove(userId: string, id: string): Promise<boolean> {
			if (!UUID.test(id)) return false;
			const deleted = await db
				.delete(savedMeals)
				.where(owned(userId, id))
				.returning({ id: savedMeals.id });
			return deleted.length > 0;
		}
	};
};

export type MealStore = ReturnType<typeof makeMealStore>;

export const getMealStore = (): MealStore => makeMealStore(getDb());
