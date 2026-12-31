import { and, asc, desc, eq, ilike, inArray, isNull, or, sql } from 'drizzle-orm';
import {
	FOOD_NOT_FOUND,
	type IngredientInput,
	type RecipeInput,
	type RowErrors,
	type StoredIngredient
} from '$lib/domain/recipe-form';
import { getDb, type Db } from './db';
import {
	foodLog,
	foods,
	leftoverBatches,
	mealPlans,
	plannedMeals,
	recipeIngredients,
	recipes,
	savedMealItems,
	savedMeals
} from './db/schema';

export interface RecipeSummary {
	id: string;
	title: string;
	servings: number;
	totalMinutes: number | null;
	sourceUrl: string | null;
	createdAt: Date;
	ingredientCount: number;
}

export interface Recipe {
	id: string;
	title: string;
	servings: number;
	totalMinutes: number | null;
	sourceUrl: string | null;
	instructions: string[];
	ingredients: StoredIngredient[];
	createdAt: Date;
	/** Planned meals (cooks and leftovers) that use this recipe; deleting removes them too. */
	plannedCount: number;
	/** Saved meals that use this recipe, for the delete confirmation. */
	savedMealCount: number;
}

const STATUSES = new Set(['parsed', 'check', 'skipped', 'unparsed']);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Makes `%`, `_` and `\` in a search term match themselves instead of acting as LIKE wildcards. */
const escapeLike = (term: string) => term.replace(/[\\%_]/g, '\\$&');

/**
 * The only code that touches the recipe tables. Every method takes the owner's id and every
 * query filters by it, so one user can never read or change another user's recipes.
 * A recipe someone else owns looks exactly like one that does not exist.
 */
export const makeRecipeStore = (db: Db) => {
	const owned = (userId: string, id: string) => and(eq(recipes.id, id), eq(recipes.userId, userId));

	/** Ids among `ids` that are foods the user can see (shared or their own). */
	const visibleFoodIds = async (userId: string, ids: string[]) => {
		const unique = [...new Set(ids)];
		if (unique.length === 0) return new Set<string>();
		const rows = await db
			.select({ id: foods.id })
			.from(foods)
			.where(and(inArray(foods.id, unique), or(eq(foods.userId, userId), isNull(foods.userId))));
		return new Set(rows.map((r) => r.id));
	};

	/** Drops links to foods the user cannot see, so a save never stores one. */
	const withVisibleFoods = async (userId: string, ingredients: IngredientInput[]) => {
		const visible = await visibleFoodIds(
			userId,
			ingredients.flatMap((i) => (i.foodId ? [i.foodId] : []))
		);
		return ingredients.map((i) =>
			i.foodId && !visible.has(i.foodId)
				? { ...i, foodId: null, grams: null, gramsSource: null }
				: i
		);
	};

	const ingredientRows = (recipeId: string, ingredients: IngredientInput[]) =>
		ingredients.map((ingredient, position) => ({
			recipeId,
			rawText: ingredient.rawText,
			position,
			quantity: ingredient.quantity === null ? null : String(ingredient.quantity),
			unit: ingredient.unit,
			name: ingredient.name,
			note: ingredient.note,
			matchStatus: ingredient.status,
			foodId: ingredient.foodId,
			grams: ingredient.grams === null ? null : String(ingredient.grams),
			gramsSource: ingredient.grams === null ? null : ingredient.gramsSource
		}));

	return {
		/**
		 * Row errors for ingredient rows linked to a food the user cannot see (another user's custom
		 * food or a missing one), keyed by row index. Empty when every link is fine.
		 */
		async foodErrors(userId: string, input: RecipeInput): Promise<Record<number, RowErrors>> {
			const visible = await visibleFoodIds(
				userId,
				input.ingredients.flatMap((i) => (i.foodId ? [i.foodId] : []))
			);
			const errors: Record<number, RowErrors> = {};
			input.ingredients.forEach((i, index) => {
				if (i.foodId && !visible.has(i.foodId)) errors[index] = { food: FOOD_NOT_FOUND };
			});
			return errors;
		},

		/** The owner's recipes, newest first, optionally filtered by words in the title. */
		async list(userId: string, search?: string): Promise<RecipeSummary[]> {
			const term = search?.trim();
			return db
				.select({
					id: recipes.id,
					title: recipes.title,
					servings: recipes.servings,
					totalMinutes: recipes.totalMinutes,
					sourceUrl: recipes.sourceUrl,
					createdAt: recipes.createdAt,
					// Table names are written out: Drizzle prints a bare "id" in a single-table query, which
					// inside the subquery would mean the ingredient's own id.
					ingredientCount: sql<number>`(select count(*)::int from "recipe_ingredients" ri where ri."recipe_id" = "recipes"."id")`
				})
				.from(recipes)
				.where(
					and(
						eq(recipes.userId, userId),
						term ? ilike(recipes.title, `%${escapeLike(term)}%`) : undefined
					)
				)
				.orderBy(desc(recipes.createdAt));
		},

		async get(userId: string, id: string): Promise<Recipe | null> {
			if (!UUID.test(id)) return null;

			const [recipe] = await db.select().from(recipes).where(owned(userId, id)).limit(1);
			if (!recipe) return null;

			const rows = await db
				.select({
					rawText: recipeIngredients.rawText,
					quantity: recipeIngredients.quantity,
					unit: recipeIngredients.unit,
					name: recipeIngredients.name,
					note: recipeIngredients.note,
					matchStatus: recipeIngredients.matchStatus,
					foodId: recipeIngredients.foodId,
					grams: recipeIngredients.grams,
					gramsSource: recipeIngredients.gramsSource,
					foodName: foods.name
				})
				.from(recipeIngredients)
				// Only foods the user can see; a link to anything else reads as no food.
				.leftJoin(
					foods,
					and(
						eq(foods.id, recipeIngredients.foodId),
						or(eq(foods.userId, userId), isNull(foods.userId))
					)
				)
				.where(eq(recipeIngredients.recipeId, recipe.id))
				.orderBy(asc(recipeIngredients.position));
			const ingredients: StoredIngredient[] = rows.map((row) => ({
				rawText: row.rawText,
				quantity: row.quantity === null ? null : Number(row.quantity),
				unit: row.unit,
				name: row.name,
				note: row.note,
				// Anything unexpected is treated as plain text, which the edit form re-parses.
				status: STATUSES.has(row.matchStatus)
					? (row.matchStatus as StoredIngredient['status'])
					: 'unparsed',
				foodId: row.foodName === null ? null : row.foodId,
				foodName: row.foodName,
				grams: row.grams === null ? null : Number(row.grams),
				gramsSource: row.grams === null ? null : row.gramsSource
			}));

			const [planned] = await db
				.select({ count: sql<number>`count(*)::int` })
				.from(plannedMeals)
				.innerJoin(
					mealPlans,
					and(eq(mealPlans.id, plannedMeals.planId), eq(mealPlans.userId, userId))
				)
				.where(eq(plannedMeals.recipeId, recipe.id));
			const [inMeals] = await db
				.select({ count: sql<number>`count(distinct ${savedMeals.id})::int` })
				.from(savedMealItems)
				.innerJoin(
					savedMeals,
					and(eq(savedMeals.id, savedMealItems.mealId), eq(savedMeals.userId, userId))
				)
				.where(eq(savedMealItems.recipeId, recipe.id));

			return {
				id: recipe.id,
				title: recipe.title,
				servings: recipe.servings,
				totalMinutes: recipe.totalMinutes,
				sourceUrl: recipe.sourceUrl,
				instructions: recipe.instructions,
				ingredients,
				createdAt: recipe.createdAt,
				plannedCount: planned?.count ?? 0,
				savedMealCount: inMeals?.count ?? 0
			};
		},

		/** Saves the recipe and its ingredient lines in one atomic batch. Returns the new id. */
		async create(userId: string, input: RecipeInput): Promise<string> {
			const id = crypto.randomUUID();
			const ingredients = await withVisibleFoods(userId, input.ingredients);
			const insertRecipe = db.insert(recipes).values({
				id,
				userId,
				title: input.title,
				servings: input.servings,
				totalMinutes: input.totalMinutes,
				sourceUrl: input.sourceUrl,
				instructions: input.steps
			});

			if (ingredients.length === 0) {
				await insertRecipe;
			} else {
				await db.batch([
					insertRecipe,
					db.insert(recipeIngredients).values(ingredientRows(id, ingredients))
				]);
			}
			return id;
		},

		/** Replaces the recipe's fields and ingredient lines atomically. False if the owner has no such recipe. */
		async update(userId: string, id: string, input: RecipeInput): Promise<boolean> {
			if (!UUID.test(id)) return false;

			// Ownership never changes, so checking first and then writing in one batch is safe.
			const [existing] = await db
				.select({ id: recipes.id })
				.from(recipes)
				.where(owned(userId, id))
				.limit(1);
			if (!existing) return false;
			const ingredients = await withVisibleFoods(userId, input.ingredients);

			const updateRecipe = db
				.update(recipes)
				.set({
					title: input.title,
					servings: input.servings,
					totalMinutes: input.totalMinutes,
					sourceUrl: input.sourceUrl,
					instructions: input.steps
				})
				.where(owned(userId, id));
			const deleteIngredients = db
				.delete(recipeIngredients)
				.where(eq(recipeIngredients.recipeId, id));

			if (ingredients.length === 0) {
				await db.batch([updateRecipe, deleteIngredients]);
			} else {
				await db.batch([
					updateRecipe,
					deleteIngredients,
					db.insert(recipeIngredients).values(ingredientRows(id, ingredients))
				]);
			}
			return true;
		},

		/**
		 * Deletes the recipe; its ingredient lines go with it, and so do its planned meals (cooks and
		 * leftovers, which carry their batch's recipe) and its leftover batches. This is the one place
		 * outside the plan store that writes plan tables. Food log entries that logged it keep their
		 * numbers and lose the link. False if the owner has no such recipe.
		 */
		async remove(userId: string, id: string): Promise<boolean> {
			if (!UUID.test(id)) return false;
			// Ownership never changes, so checking first and then writing in one batch is safe.
			const [existing] = await db
				.select({ id: recipes.id })
				.from(recipes)
				.where(owned(userId, id))
				.limit(1);
			if (!existing) return false;

			const ownedPlans = db
				.select({ id: mealPlans.id })
				.from(mealPlans)
				.where(eq(mealPlans.userId, userId));
			await db.batch([
				db
					.delete(plannedMeals)
					.where(and(eq(plannedMeals.recipeId, id), inArray(plannedMeals.planId, ownedPlans))),
				db
					.delete(leftoverBatches)
					.where(and(eq(leftoverBatches.recipeId, id), eq(leftoverBatches.userId, userId))),
				// Log entries keep their snapshotted numbers; only the link to the recipe goes.
				db
					.update(foodLog)
					.set({ recipeId: null })
					.where(and(eq(foodLog.recipeId, id), eq(foodLog.userId, userId))),
				db.delete(recipes).where(owned(userId, id))
			]);
			return true;
		}
	};
};

export type RecipeStore = ReturnType<typeof makeRecipeStore>;

export const getRecipeStore = (): RecipeStore => makeRecipeStore(getDb());
