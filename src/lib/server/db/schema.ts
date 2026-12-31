import { sql } from 'drizzle-orm';
import {
	type AnyPgColumn,
	boolean,
	check,
	date,
	index,
	integer,
	numeric,
	pgEnum,
	pgTable,
	text,
	timestamp,
	uniqueIndex,
	uuid
} from 'drizzle-orm/pg-core';

// `user_id` columns hold the Firebase Auth uid. Every query on user data must filter by it.

/**
 * The extra label nutrients (see `src/lib/domain/nutrients.ts`), nullable: null means unknown.
 * Per 100 g on `foods`, per entry on `food_log`. A spec checks this matches the registry.
 */
const extraNutrientColumns = () => ({
	satFatG: numeric('sat_fat_g', { precision: 10, scale: 3 }),
	transFatG: numeric('trans_fat_g', { precision: 10, scale: 3 }),
	cholesterolMg: numeric('cholesterol_mg', { precision: 10, scale: 3 }),
	sodiumMg: numeric('sodium_mg', { precision: 10, scale: 3 }),
	fiberG: numeric('fiber_g', { precision: 10, scale: 3 }),
	sugarsG: numeric('sugars_g', { precision: 10, scale: 3 }),
	addedSugarsG: numeric('added_sugars_g', { precision: 10, scale: 3 }),
	vitaminDUg: numeric('vitamin_d_ug', { precision: 10, scale: 3 }),
	calciumMg: numeric('calcium_mg', { precision: 10, scale: 3 }),
	ironMg: numeric('iron_mg', { precision: 10, scale: 3 }),
	potassiumMg: numeric('potassium_mg', { precision: 10, scale: 3 })
});

export const mealSlot = pgEnum('meal_slot', ['breakfast', 'lunch', 'dinner', 'snack']);

/** Nutrition reference data. `user_id` null = shared (USDA / Open Food Facts import). */
export const foods = pgTable(
	'foods',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		userId: text('user_id'),
		name: text('name').notNull(),
		source: text('source').notNull().default('custom'), // 'usda' | 'off' | 'custom'
		sourceId: text('source_id'),
		kcalPer100g: numeric('kcal_per_100g', { precision: 7, scale: 2 }).notNull(),
		proteinPer100g: numeric('protein_per_100g', { precision: 7, scale: 2 }).notNull(),
		carbsPer100g: numeric('carbs_per_100g', { precision: 7, scale: 2 }).notNull(),
		fatPer100g: numeric('fat_per_100g', { precision: 7, scale: 2 }).notNull(),
		...extraNutrientColumns(),
		/** The label's serving, as entered: its weight and an optional name ("bar", "2/3 cup"). */
		servingGrams: numeric('serving_grams', { precision: 9, scale: 2 }),
		servingName: text('serving_name'),
		aisle: text('aisle')
	},
	(t) => [
		index('foods_name_idx').on(t.name),
		index('foods_user_idx').on(t.userId),
		/** One row per USDA food; custom foods have a null `source_id`, and nulls are distinct. */
		uniqueIndex('foods_source_source_id_unique').on(t.source, t.sourceId)
	]
);

/** Unit conversions per food: 1 cup of flour = 120 g, 1 each onion = 110 g. */
export const foodUnits = pgTable('food_units', {
	id: uuid('id').primaryKey().defaultRandom(),
	foodId: uuid('food_id')
		.notNull()
		.references(() => foods.id, { onDelete: 'cascade' }),
	unit: text('unit').notNull(),
	grams: numeric('grams', { precision: 9, scale: 2 }).notNull()
});

export const recipes = pgTable(
	'recipes',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		userId: text('user_id').notNull(),
		title: text('title').notNull(),
		servings: integer('servings').notNull(),
		totalMinutes: integer('total_minutes'),
		sourceUrl: text('source_url'),
		instructions: text('instructions').array().notNull().default([]),
		createdAt: timestamp('created_at').notNull().defaultNow()
	},
	(t) => [index('recipes_user_idx').on(t.userId)]
);

export const recipeIngredients = pgTable('recipe_ingredients', {
	id: uuid('id').primaryKey().defaultRandom(),
	recipeId: uuid('recipe_id')
		.notNull()
		.references(() => recipes.id, { onDelete: 'cascade' }),
	foodId: uuid('food_id').references(() => foods.id),
	rawText: text('raw_text').notNull(),
	/** Display order within the recipe, starting at 0. */
	position: integer('position').notNull().default(0),
	quantity: numeric('quantity', { precision: 9, scale: 3 }),
	unit: text('unit'),
	/** Plain ingredient name without amount or prep notes. Null on rows saved before structured rows. */
	name: text('name'),
	note: text('note'),
	/** Weight in grams for a linked row whose amount does not convert. */
	grams: numeric('grams', { precision: 9, scale: 2 }),
	/** Who set `grams`: 'user' or 'ai' (an AI estimate, shown as one until the user edits it). */
	gramsSource: text('grams_source'),
	/**
	 * 'parsed' | 'check' | 'skipped': drives the row chip. 'unparsed' marks rows saved as plain
	 * text before structured rows existed; the edit form pre-fills them with the line parser.
	 */
	matchStatus: text('match_status').notNull().default('check')
});

/** One row per user: the AI import count for `day` (UTC) and the time of their last import. */
export const importUsage = pgTable('import_usage', {
	userId: text('user_id').primaryKey(),
	day: date('day').notNull(),
	aiCount: integer('ai_count').notNull().default(0),
	lastImportAt: timestamp('last_import_at', { withTimezone: true }).notNull(),
	/** AI food matching runs on `match_day` (UTC), capped separately from AI imports. */
	matchCount: integer('match_count').notNull().default(0),
	matchDay: date('match_day'),
	/** Food label photo reads on `label_day` (UTC), capped separately too. */
	labelCount: integer('label_count').notNull().default(0),
	labelDay: date('label_day')
});

export const mealPlans = pgTable(
	'meal_plans',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		userId: text('user_id').notNull(),
		weekStart: date('week_start').notNull()
	},
	(t) => [
		index('meal_plans_user_week_idx').on(t.userId, t.weekStart),
		uniqueIndex('meal_plans_user_week_unique').on(t.userId, t.weekStart)
	]
);

/** A cooked batch that later meals can draw leftovers from. */
export const leftoverBatches = pgTable(
	'leftover_batches',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		userId: text('user_id').notNull(),
		recipeId: uuid('recipe_id')
			.notNull()
			.references(() => recipes.id),
		cookedOn: date('cooked_on').notNull(),
		servingsCooked: integer('servings_cooked').notNull(),
		/**
		 * Free servings: spare (cooked minus eaten at the cook) minus servings drawn by planned
		 * leftovers. Only ever changed by conditional single-statement updates, so it never goes below 0.
		 */
		servingsRemaining: integer('servings_remaining').notNull(),
		eatBy: date('eat_by'),
		/** The planned cook that made this batch. */
		cookMealId: uuid('cook_meal_id')
			.unique()
			.references((): AnyPgColumn => plannedMeals.id, { onDelete: 'set null' }),
		thrownOutAt: timestamp('thrown_out_at', { withTimezone: true })
	},
	(t) => [index('leftover_batches_user_idx').on(t.userId)]
);

export const plannedMeals = pgTable(
	'planned_meals',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		planId: uuid('plan_id')
			.notNull()
			.references(() => mealPlans.id, { onDelete: 'cascade' }),
		date: date('date').notNull(),
		slot: mealSlot('slot').notNull(),
		/** Set for cooks and leftovers (a leftover carries its batch's recipe). Null for foods. */
		recipeId: uuid('recipe_id').references(() => recipes.id),
		/** Cook: servings eaten at this meal. Leftover: servings drawn from the batch. */
		servings: integer('servings').notNull().default(1),
		/** Leftover meals draw from a batch and add nothing to the grocery list. */
		isLeftover: boolean('is_leftover').notNull().default(false),
		leftoverBatchId: uuid('leftover_batch_id').references(() => leftoverBatches.id),
		/** Food entries: the food and its amount in `unit` ('g' or one of the food's units). */
		foodId: uuid('food_id').references(() => foods.id),
		quantity: numeric('quantity', { precision: 9, scale: 3 }),
		unit: text('unit'),
		/** Order within the slot, in the order entries were added. */
		position: integer('position').notNull().default(0)
	},
	(t) => [
		index('planned_meals_plan_idx').on(t.planId),
		index('planned_meals_batch_idx').on(t.leftoverBatchId)
	]
);

/**
 * A named set of foods and recipes to add to the plan or the food log in one step. It is only a
 * template: using it copies its items, and nothing points back to it.
 */
export const savedMeals = pgTable(
	'saved_meals',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		userId: text('user_id').notNull(),
		name: text('name').notNull(),
		createdAt: timestamp('created_at').notNull().defaultNow()
	},
	(t) => [index('saved_meals_user_idx').on(t.userId)]
);

/**
 * Owned through `saved_meals.user_id`. Either a food with `quantity` and `unit`, or a recipe with
 * whole `servings`. Deleting the food or recipe removes the item.
 */
export const savedMealItems = pgTable(
	'saved_meal_items',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		mealId: uuid('meal_id')
			.notNull()
			.references(() => savedMeals.id, { onDelete: 'cascade' }),
		position: integer('position').notNull(),
		foodId: uuid('food_id').references(() => foods.id, { onDelete: 'cascade' }),
		quantity: numeric('quantity', { precision: 9, scale: 3 }),
		unit: text('unit'),
		recipeId: uuid('recipe_id').references(() => recipes.id, { onDelete: 'cascade' }),
		servings: integer('servings')
	},
	(t) => [
		index('saved_meal_items_meal_idx').on(t.mealId),
		index('saved_meal_items_food_idx').on(t.foodId),
		index('saved_meal_items_recipe_idx').on(t.recipeId),
		check(
			'saved_meal_items_kind',
			sql`(${t.foodId} is not null and ${t.quantity} is not null and ${t.unit} is not null and ${t.recipeId} is null and ${t.servings} is null) or (${t.foodId} is null and ${t.quantity} is null and ${t.unit} is null and ${t.recipeId} is not null and ${t.servings} is not null)`
		)
	]
);

/** One per plan week. Owned through `meal_plans.user_id`. */
export const groceryLists = pgTable(
	'grocery_lists',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		planId: uuid('plan_id')
			.notNull()
			.references(() => mealPlans.id, { onDelete: 'cascade' })
	},
	(t) => [uniqueIndex('grocery_lists_plan_unique').on(t.planId)]
);

/**
 * The list itself is rebuilt from the plan on every load; rows here are only user state:
 * a tick of a derived item (`item_key` set, `ticked_amount` = its amounts when ticked) or an
 * item the user added (`is_extra`).
 */
export const groceryItems = pgTable(
	'grocery_items',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		listId: uuid('list_id')
			.notNull()
			.references(() => groceryLists.id, { onDelete: 'cascade' }),
		foodId: uuid('food_id').references(() => foods.id),
		name: text('name').notNull(),
		quantity: numeric('quantity', { precision: 9, scale: 3 }),
		unit: text('unit'),
		aisle: text('aisle'),
		checked: boolean('checked').notNull().default(false),
		/** Meals that need this item, shown as "Turkey chili, Fish tacos". */
		forMeals: text('for_meals').array().notNull().default([]),
		/** Normalized name of the derived item this tick is for. Null for extra items. */
		itemKey: text('item_key'),
		isExtra: boolean('is_extra').notNull().default(false),
		/** The derived item's amounts when ticked (`serializeAmounts`), to spot "more needed". */
		tickedAmount: text('ticked_amount')
	},
	(t) => [uniqueIndex('grocery_items_list_key_unique').on(t.listId, t.itemKey)]
);

/** The aisle a user moved an item name to; applies on every week. */
export const groceryAisleChoices = pgTable(
	'grocery_aisle_choices',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		userId: text('user_id').notNull(),
		nameKey: text('name_key').notNull(),
		aisle: text('aisle').notNull()
	},
	(t) => [uniqueIndex('grocery_aisle_choices_user_name_unique').on(t.userId, t.nameKey)]
);

export const pantryItems = pgTable('pantry_items', {
	id: uuid('id').primaryKey().defaultRandom(),
	userId: text('user_id').notNull(),
	foodId: uuid('food_id')
		.notNull()
		.references(() => foods.id),
	/** Staples (oil, salt) never go on the grocery list. */
	isStaple: boolean('is_staple').notNull().default(false)
});

/** Macros are copied at log time so editing a recipe later does not rewrite history. */
export const foodLog = pgTable(
	'food_log',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		userId: text('user_id').notNull(),
		date: date('date').notNull(),
		slot: mealSlot('slot'),
		label: text('label').notNull(),
		recipeId: uuid('recipe_id').references(() => recipes.id),
		foodId: uuid('food_id').references(() => foods.id),
		servings: numeric('servings', { precision: 6, scale: 2 }).notNull().default('1'),
		kcal: numeric('kcal', { precision: 8, scale: 2 }).notNull(),
		proteinG: numeric('protein_g', { precision: 8, scale: 2 }).notNull(),
		carbsG: numeric('carbs_g', { precision: 8, scale: 2 }).notNull(),
		fatG: numeric('fat_g', { precision: 8, scale: 2 }).notNull(),
		...extraNutrientColumns(),
		/** When the entry was logged, to list a day's entries in order. */
		loggedAt: timestamp('logged_at', { withTimezone: true }).notNull().defaultNow()
	},
	(t) => [index('food_log_user_date_idx').on(t.userId, t.date)]
);

export const nutritionGoals = pgTable('nutrition_goals', {
	userId: text('user_id').primaryKey(),
	kcal: integer('kcal').notNull().default(2000),
	proteinG: integer('protein_g').notNull().default(140),
	carbsG: integer('carbs_g').notNull().default(230),
	fatG: integer('fat_g').notNull().default(70)
});
