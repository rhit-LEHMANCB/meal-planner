import {
	and,
	asc,
	count,
	countDistinct,
	eq,
	ilike,
	inArray,
	isNull,
	or,
	sql,
	type SQL
} from 'drizzle-orm';
import type { FoodInput, FoodRowInput, FoodUnitInput } from '$lib/domain/food-form';
import { FOOD_LIMITS, WEIGHT_UNITS } from '$lib/domain/food-form';
import { searchStem, suggestQuery } from '$lib/domain/food-match';
import { planSearch, rankFoods, type QueryWord, type RankedFood } from '$lib/domain/food-search';
import { EXTRA_KEYS, type Extras } from '$lib/domain/nutrients';
import type { FoodNutrition } from '$lib/domain/nutrition';
import { offeredUnits } from '$lib/domain/units';
import { getDb, type Db } from './db';
import {
	foodLog,
	foodUnits,
	foods,
	groceryItems,
	groceryLists,
	mealPlans,
	pantryItems,
	plannedMeals,
	recipeIngredients,
	recipes,
	savedMealItems,
	savedMeals
} from './db/schema';

export interface FoodOption {
	id: string;
	name: string;
	/** True for the user's own custom food, false for a shared one. */
	own: boolean;
	/** Units the food can be measured in: 'g' first, then its own, then other volumes that convert. */
	units: string[];
}

export const SEARCH_LIMIT = 20;

/**
 * Foods a search reads from the database before ranking them in code. With this pool, no top hit
 * among the common ingredients checked against the USDA names differs from ranking every food.
 */
export const SEARCH_POOL = 150;

export interface SearchOptions {
	/**
	 * Also return foods with only some of the core words when fewer than three have them all. For
	 * suggestions and AI candidates; manual search shows only full matches, so "no foods match" and
	 * "create" still appear for a new food's name.
	 */
	partial?: boolean;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A food with everything its page and form need. */
export interface FullFood {
	id: string;
	name: string;
	own: boolean;
	source: string;
	servingGrams: number | null;
	servingName: string | null;
	kcalPer100g: number;
	proteinPer100g: number;
	carbsPer100g: number;
	fatPer100g: number;
	extras: Extras;
	units: FoodUnitInput[];
}

/** A row on My foods. */
export interface OwnFoodSummary {
	id: string;
	name: string;
	kcalPer100g: number;
	servingGrams: number | null;
	servingName: string | null;
}

/** Where a food is used, for the delete confirmation. */
export interface FoodUsage {
	recipeRows: number;
	plannedEntries: number;
	savedMeals: number;
	logEntries: number;
}

const decimalOrNull = (v: number | null | undefined) => (v == null ? null : String(v));

/** The extra-nutrient columns of a row, keyed like the schema (null = unknown). */
const extraColumns = (extras: Extras | undefined) =>
	Object.fromEntries(EXTRA_KEYS.map((k) => [k, decimalOrNull(extras?.[k])])) as Record<
		(typeof EXTRA_KEYS)[number],
		string | null
	>;

/** Selects the extras columns of `foods` by key. */
const extraSelect = Object.fromEntries(EXTRA_KEYS.map((k) => [k, foods[k]])) as {
	[K in (typeof EXTRA_KEYS)[number]]: (typeof foods)[K];
};

const readExtras = (row: Record<string, unknown>): Extras =>
	Object.fromEntries(
		EXTRA_KEYS.map((k) => [k, row[k] === null || row[k] === undefined ? null : Number(row[k])])
	);

/** A custom food's editable columns. */
const customFoodFields = (input: FoodRowInput) => ({
	name: input.name,
	kcalPer100g: String(input.kcalPer100g),
	proteinPer100g: String(input.proteinPer100g),
	carbsPer100g: String(input.carbsPer100g),
	fatPer100g: String(input.fatPer100g),
	...extraColumns(input.extras),
	servingGrams: decimalOrNull(input.servingGrams),
	servingName: input.servingName ?? null
});

/** The row for a new custom food, with its id chosen up front so it can go in a batch. */
export const customFoodRow = (userId: string, input: FoodRowInput) => ({
	id: crypto.randomUUID(),
	userId,
	source: 'custom',
	...customFoodFields(input)
});

/** The unit rows for a food. */
export const customUnitRows = (foodId: string, units: FoodUnitInput[] = []) =>
	units.map((u) => ({ foodId, unit: u.unit, grams: String(u.grams) }));

const escapeLike = (term: string) => term.replace(/[\\%_]/g, '\\$&');

/**
 * Foods a user can see: shared foods (`user_id` null) and their own custom foods. Writes only ever
 * create rows owned by the user. Another user's custom food looks exactly like a missing one.
 */
export const makeFoodStore = (db: Db) => {
	const visible = (userId: string) => or(eq(foods.userId, userId), isNull(foods.userId));

	const withUnits = async (rows: { id: string; name: string; userId: string | null }[]) => {
		const ids = rows.map((r) => r.id);
		const units = ids.length
			? await db
					.select({ foodId: foodUnits.foodId, unit: foodUnits.unit })
					.from(foodUnits)
					.where(inArray(foodUnits.foodId, ids))
					.orderBy(asc(foodUnits.unit))
			: [];
		return rows.map((r): FoodOption => ({
			id: r.id,
			name: r.name,
			own: r.userId !== null,
			units: offeredUnits(units.filter((u) => u.foodId === r.id).map((u) => u.unit))
		}));
	};

	return {
		/**
		 * Own and shared foods for a query, at most 20, ranked by `rankFoods` (own foods first). One
		 * query reads a pool of candidates: a common ingredient's known food, foods containing every
		 * core word and, with `partial`, foods with a word starting with any of them.
		 */
		async rankedSearch(
			userId: string,
			query: string,
			limit = SEARCH_LIMIT,
			{ partial = false }: SearchOptions = {}
		): Promise<RankedFood<FoodOption>[]> {
			const plan = planSearch(query);
			if (!plan) return [];
			const contains = and(
				...plan.core.map((q) => ilike(foods.name, `%${escapeLike(q.stem)}%`))
			) as SQL;
			// `\m` is a word start. Stems hold only letters, digits and "%", none special in a regex.
			const wordStart = (q: QueryWord) => sql`${foods.name} ~* ${'\\m' + q.stem}`;
			const startsWord = plan.core.map(wordStart);
			const startsName = plan.core.map((q) => ilike(foods.name, `${escapeLike(q.stem)}%`));
			const alias = plan.aliases.length
				? and(isNull(foods.userId), inArray(foods.name, plan.aliases))
				: undefined;
			const matchCount = (conditions: SQL[]) =>
				sql.join(
					conditions.map((c) => sql`(${c})::int`),
					sql` + `
				);
			const rows = await db
				.select({ id: foods.id, name: foods.name, userId: foods.userId })
				.from(foods)
				.where(
					and(
						visible(userId),
						or(
							alias,
							contains,
							...(partial && plan.core.length > 1 ? plan.anchors.map(wordStart) : [])
						)
					)
				)
				.orderBy(
					// Full matches before partial ones, so own partial matches cannot crowd them out.
					...(alias ? [sql`(${alias}) desc`] : []),
					sql`(${contains}) desc`,
					sql`${foods.userId} is null`,
					sql`${matchCount(startsWord)} desc`,
					sql`${matchCount(startsName)} desc`,
					sql`length(${foods.name})`,
					asc(foods.name)
				)
				.limit(SEARCH_POOL);
			const ranked = rankFoods(
				plan,
				rows.map((r) => ({ ...r, own: r.userId !== null })),
				Math.min(Math.max(1, limit), SEARCH_LIMIT),
				{ partial }
			);
			const options = await withUnits(ranked.map((r) => r.food));
			return ranked.map((r, i) => ({ ...r, food: options[i] }));
		},

		/** The foods `rankedSearch` finds, best first. */
		async search(
			userId: string,
			query: string,
			limit = SEARCH_LIMIT,
			options: SearchOptions = {}
		): Promise<FoodOption[]> {
			return (await this.rankedSearch(userId, query, limit, options)).map((r) => r.food);
		},

		/** The foods among `ids` the user can see, with their units. */
		async getMany(userId: string, ids: string[]): Promise<FoodOption[]> {
			const unique = [...new Set(ids)].filter((id) => UUID.test(id));
			if (unique.length === 0) return [];
			const rows = await db
				.select({ id: foods.id, name: foods.name, userId: foods.userId })
				.from(foods)
				.where(and(inArray(foods.id, unique), visible(userId)));
			return withUnits(rows);
		},

		/**
		 * The best food for each ingredient name (the top search hit for its `suggestQuery`), or null
		 * when nothing matches or the top hit matches too few of the name's words.
		 * Names are searched one by one; callers cap how many.
		 */
		async suggest(userId: string, names: string[]): Promise<(FoodOption | null)[]> {
			return Promise.all(
				names.map(async (name) => {
					const query = suggestQuery(name);
					if (!query) return null;
					const [best] = await this.rankedSearch(userId, query, 1, { partial: true });
					return best?.confident ? best.food : null;
				})
			);
		},

		/** Per-100 g numbers and unit weights for the foods among `ids` the user can see. */
		async nutritionFor(userId: string, ids: string[]): Promise<Map<string, FoodNutrition>> {
			const unique = [...new Set(ids)].filter((id) => UUID.test(id));
			const map = new Map<string, FoodNutrition>();
			if (unique.length === 0) return map;
			const rows = await db
				.select({
					id: foods.id,
					kcal: foods.kcalPer100g,
					protein: foods.proteinPer100g,
					carbs: foods.carbsPer100g,
					fat: foods.fatPer100g,
					...extraSelect
				})
				.from(foods)
				.where(and(inArray(foods.id, unique), visible(userId)));
			const units = rows.length
				? await db
						.select({ foodId: foodUnits.foodId, unit: foodUnits.unit, grams: foodUnits.grams })
						.from(foodUnits)
						.where(
							inArray(
								foodUnits.foodId,
								rows.map((r) => r.id)
							)
						)
				: [];
			for (const r of rows) {
				map.set(r.id, {
					id: r.id,
					kcalPer100g: Number(r.kcal),
					proteinPer100g: Number(r.protein),
					carbsPer100g: Number(r.carbs),
					fatPer100g: Number(r.fat),
					extras: readExtras(r),
					units: Object.fromEntries(
						units.filter((u) => u.foodId === r.id).map((u) => [u.unit, Number(u.grams)])
					)
				});
			}
			return map;
		},

		async get(userId: string, id: string): Promise<FoodOption | null> {
			if (!UUID.test(id)) return null;
			const rows = await db
				.select({ id: foods.id, name: foods.name, userId: foods.userId })
				.from(foods)
				.where(and(eq(foods.id, id), visible(userId)))
				.limit(1);
			return (await withUnits(rows))[0] ?? null;
		},

		/** Creates a custom food owned by the user, with its units, in one batch. Returns its id. */
		async create(userId: string, input: FoodRowInput): Promise<string> {
			const row = customFoodRow(userId, input);
			const unitRows = customUnitRows(row.id, input.units);
			if (unitRows.length === 0) await db.insert(foods).values(row);
			else await db.batch([db.insert(foods).values(row), db.insert(foodUnits).values(unitRows)]);
			return row.id;
		},

		/** The user's own foods by name, optionally filtered by words in the name. */
		async listOwn(userId: string, query = ''): Promise<OwnFoodSummary[]> {
			const words = query
				.trim()
				.split(/\s+/)
				.filter(Boolean)
				.map((w) => escapeLike(searchStem(w)));
			const rows = await db
				.select({
					id: foods.id,
					name: foods.name,
					kcal: foods.kcalPer100g,
					servingGrams: foods.servingGrams,
					servingName: foods.servingName
				})
				.from(foods)
				.where(and(eq(foods.userId, userId), ...words.map((w) => ilike(foods.name, `%${w}%`))))
				.orderBy(asc(foods.name));
			return rows.map((r) => ({
				id: r.id,
				name: r.name,
				kcalPer100g: Number(r.kcal),
				servingGrams: r.servingGrams === null ? null : Number(r.servingGrams),
				servingName: r.servingName
			}));
		},

		/** A visible food with all its nutrients, serving and units; null when not visible. */
		async getFull(userId: string, id: string): Promise<FullFood | null> {
			if (!UUID.test(id)) return null;
			const [row] = await db
				.select({
					id: foods.id,
					name: foods.name,
					userId: foods.userId,
					source: foods.source,
					servingGrams: foods.servingGrams,
					servingName: foods.servingName,
					kcal: foods.kcalPer100g,
					protein: foods.proteinPer100g,
					carbs: foods.carbsPer100g,
					fat: foods.fatPer100g,
					...extraSelect
				})
				.from(foods)
				.where(and(eq(foods.id, id), visible(userId)))
				.limit(1);
			if (!row) return null;
			const units = await db
				.select({ unit: foodUnits.unit, grams: foodUnits.grams })
				.from(foodUnits)
				.where(eq(foodUnits.foodId, row.id))
				.orderBy(asc(foodUnits.unit));
			return {
				id: row.id,
				name: row.name,
				own: row.userId !== null,
				source: row.source,
				servingGrams: row.servingGrams === null ? null : Number(row.servingGrams),
				servingName: row.servingName,
				kcalPer100g: Number(row.kcal),
				proteinPer100g: Number(row.protein),
				carbsPer100g: Number(row.carbs),
				fatPer100g: Number(row.fat),
				extras: readExtras(row),
				units: units.map((u) => ({ unit: u.unit, grams: Number(u.grams) }))
			};
		},

		/** Replaces an own food's fields and units in one batch. False when it is not the user's. */
		async update(userId: string, id: string, input: FoodInput): Promise<boolean> {
			if (!UUID.test(id)) return false;
			// Ownership never changes, so checking first and then writing in one batch is safe.
			const [own] = await db
				.select({ id: foods.id })
				.from(foods)
				.where(and(eq(foods.id, id), eq(foods.userId, userId)))
				.limit(1);
			if (!own) return false;
			const fields = customFoodFields(input);
			const unitRows = customUnitRows(id, input.units);
			await db.batch([
				db
					.update(foods)
					.set(fields)
					.where(and(eq(foods.id, id), eq(foods.userId, userId))),
				db.delete(foodUnits).where(eq(foodUnits.foodId, id)),
				...(unitRows.length ? [db.insert(foodUnits).values(unitRows)] : [])
			]);
			return true;
		},

		/** How many of the user's recipe rows, planned entries and log entries use an own food. */
		async usage(userId: string, id: string): Promise<FoodUsage> {
			if (!UUID.test(id)) return { recipeRows: 0, plannedEntries: 0, savedMeals: 0, logEntries: 0 };
			const [recipeRows, plannedEntries, meals, logEntries] = await Promise.all([
				db
					.select({ n: count() })
					.from(recipeIngredients)
					.innerJoin(
						recipes,
						and(eq(recipes.id, recipeIngredients.recipeId), eq(recipes.userId, userId))
					)
					.where(eq(recipeIngredients.foodId, id)),
				db
					.select({ n: count() })
					.from(plannedMeals)
					.innerJoin(
						mealPlans,
						and(eq(mealPlans.id, plannedMeals.planId), eq(mealPlans.userId, userId))
					)
					.where(eq(plannedMeals.foodId, id)),
				db
					.select({ n: countDistinct(savedMealItems.mealId) })
					.from(savedMealItems)
					.innerJoin(
						savedMeals,
						and(eq(savedMeals.id, savedMealItems.mealId), eq(savedMeals.userId, userId))
					)
					.where(eq(savedMealItems.foodId, id)),
				db
					.select({ n: count() })
					.from(foodLog)
					.where(and(eq(foodLog.foodId, id), eq(foodLog.userId, userId)))
			]);
			return {
				recipeRows: recipeRows[0]?.n ?? 0,
				plannedEntries: plannedEntries[0]?.n ?? 0,
				savedMeals: meals[0]?.n ?? 0,
				logEntries: logEntries[0]?.n ?? 0
			};
		},

		/**
		 * Deletes an own food in one batch: recipe rows lose the link (amounts and grams stay),
		 * planned entries of it go, log entries keep their numbers, grocery rows lose the link, then
		 * pantry rows, its units and the food go. Its saved meal items go with it (foreign key).
		 * False when it is not the user's food.
		 */
		async remove(userId: string, id: string): Promise<boolean> {
			if (!UUID.test(id)) return false;
			const [own] = await db
				.select({ id: foods.id })
				.from(foods)
				.where(and(eq(foods.id, id), eq(foods.userId, userId)))
				.limit(1);
			if (!own) return false;
			const ownRecipes = db
				.select({ id: recipes.id })
				.from(recipes)
				.where(eq(recipes.userId, userId));
			const ownPlans = db
				.select({ id: mealPlans.id })
				.from(mealPlans)
				.where(eq(mealPlans.userId, userId));
			const ownLists = db
				.select({ id: groceryLists.id })
				.from(groceryLists)
				.where(inArray(groceryLists.planId, ownPlans));
			await db.batch([
				db
					.update(recipeIngredients)
					.set({ foodId: null, gramsSource: null })
					.where(
						and(eq(recipeIngredients.foodId, id), inArray(recipeIngredients.recipeId, ownRecipes))
					),
				db
					.delete(plannedMeals)
					.where(and(eq(plannedMeals.foodId, id), inArray(plannedMeals.planId, ownPlans))),
				db
					.update(foodLog)
					.set({ foodId: null })
					.where(and(eq(foodLog.foodId, id), eq(foodLog.userId, userId))),
				db
					.update(groceryItems)
					.set({ foodId: null })
					.where(and(eq(groceryItems.foodId, id), inArray(groceryItems.listId, ownLists))),
				db
					.delete(pantryItems)
					.where(and(eq(pantryItems.foodId, id), eq(pantryItems.userId, userId))),
				db.delete(foodUnits).where(eq(foodUnits.foodId, id)),
				db.delete(foods).where(and(eq(foods.id, id), eq(foods.userId, userId)))
			]);
			return true;
		},

		/** Copies a visible food into the user's own foods. Returns the copy's id, or null. */
		async copy(userId: string, id: string): Promise<string | null> {
			const food = await this.getFull(userId, id);
			if (!food) return null;
			const suffix = ' (copy)';
			return this.create(userId, {
				name: food.name.slice(0, FOOD_LIMITS.nameMax - suffix.length) + suffix,
				kcalPer100g: food.kcalPer100g,
				proteinPer100g: food.proteinPer100g,
				carbsPer100g: food.carbsPer100g,
				fatPer100g: food.fatPer100g,
				extras: food.extras,
				servingGrams: food.servingGrams,
				servingName: food.servingName,
				// Shared portions can break the form's unit rules; keep only units the form accepts.
				units: food.units.filter(
					(u, i, all) =>
						u.unit.length >= 1 &&
						u.unit.length <= FOOD_LIMITS.unitNameMax &&
						!WEIGHT_UNITS.has(u.unit) &&
						all.findIndex((v) => v.unit === u.unit) === i
				)
			});
		}
	};
};

export type FoodStore = ReturnType<typeof makeFoodStore>;

/** A search result plus its numbers, so the browser can preview nutrition. */
export type FoodWithNutrition = FoodOption & { nutrition: FoodNutrition | null };

/** Attaches per-100 g numbers and unit weights to foods (one query for all of them). */
export const withNutrition = async (
	store: FoodStore,
	userId: string,
	options: FoodOption[]
): Promise<FoodWithNutrition[]> => {
	const numbers = await store.nutritionFor(
		userId,
		options.map((o) => o.id)
	);
	return options.map((o) => ({ ...o, nutrition: numbers.get(o.id) ?? null }));
};

export const getFoodStore = (): FoodStore => makeFoodStore(getDb());
