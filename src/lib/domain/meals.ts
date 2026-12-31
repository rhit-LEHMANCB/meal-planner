// Saved meals: named sets of foods and recipes that are copied onto the plan or into the food log.
import { formatServings } from './format';
import { formatAmount } from './ingredient-line';
import {
	entryNutrition,
	sumMacros,
	type FoodNutrition,
	type Macros,
	type RecipeNutrition
} from './nutrition';
import { isAfterCook, isPastEatBy, SLOTS, type PlanEntry, type Slot, type SlotRef } from './plan';

export const MEAL_LIMITS = { nameMax: 120, itemsMax: 30, mealsMax: 100 } as const;

/** What an item needs to be saved or used. */
export type MealItemInput =
	| { kind: 'food'; foodId: string; amount: number; unit: string }
	| { kind: 'recipe'; recipeId: string; servings: number };

export interface MealInput {
	name: string;
	items: MealItemInput[];
}

/** A stored item with what is needed to show and edit it. */
export type MealItem =
	| {
			kind: 'food';
			foodId: string;
			name: string;
			amount: number;
			unit: string;
			/** The units the food has now; the saved `unit` may no longer be one of them. */
			units: string[];
	  }
	| { kind: 'recipe'; recipeId: string; name: string; servings: number };

export interface Meal {
	id: string;
	name: string;
	items: MealItem[];
}

/** A meal as the plan and the log offer it. */
export interface MealOption extends Meal {
	kcal: number;
	partial: boolean;
}

/** "Egg · 2 each", "Granola · 1 serving" */
export const itemLabel = (item: MealItem) =>
	item.kind === 'food'
		? `${item.name} · ${formatAmount(item.amount)} ${item.unit}`
		: `${item.name} · ${formatServings(item.servings)}`;

/** The items a slot's entries make: a cook counts as servings eaten, a leftover as servings drawn. */
export const itemsFromEntries = (entries: PlanEntry[]): MealItemInput[] =>
	entries.flatMap((e): MealItemInput[] => {
		if (e.kind === 'food') {
			return e.foodId && e.amount !== null && e.unit !== null
				? [{ kind: 'food', foodId: e.foodId, amount: e.amount, unit: e.unit }]
				: [];
		}
		return e.recipeId ? [{ kind: 'recipe', recipeId: e.recipeId, servings: e.servings }] : [];
	});

/** A meal's total from current foods; partial when any item lacks a weight or some nutrition. */
export const mealNutrition = (
	items: MealItemInput[],
	recipesById: Map<string, RecipeNutrition>,
	foodsById: Map<string, FoodNutrition>
): { macros: Macros; partial: boolean } => {
	const parts = items.map((item) =>
		entryNutrition(
			item.kind === 'food'
				? { ...item, date: '', recipeId: null, servings: 1 }
				: { ...item, kind: 'cook', date: '', foodId: null, amount: null, unit: null },
			recipesById,
			foodsById
		)
	);
	return {
		macros: sumMacros(parts.map((p) => p.macros)),
		partial: parts.some((p) => p.partial)
	};
};

/** A batch that may cover a recipe item. */
export interface CandidateBatch {
	id: string;
	recipeId: string;
	cookedOn: string;
	/** Null when the cook is gone. */
	cookSlot: Slot | null;
	eatBy: string | null;
	free: number;
}

export type ResolvedItem =
	| { kind: 'food'; foodId: string; amount: number; unit: string }
	| { kind: 'leftover'; recipeId: string; batchId: string; servings: number }
	| { kind: 'cook'; recipeId: string; servings: number };

/** Soonest eat-by first (none last), then the earlier cook. */
const byEatBy = (a: CandidateBatch, b: CandidateBatch) =>
	(a.eatBy ?? '9999').localeCompare(b.eatBy ?? '9999') ||
	a.cookedOn.localeCompare(b.cookedOn) ||
	SLOTS.indexOf(a.cookSlot ?? 'breakfast') - SLOTS.indexOf(b.cookSlot ?? 'breakfast');

/**
 * The plan entries a meal makes in a slot. A recipe item draws from one batch that was cooked
 * before the slot, is still good that day and has enough free servings for the whole item, else it
 * is a cook of exactly its servings. Servings taken by earlier items of the meal are counted.
 */
export const resolveMeal = (
	items: MealItemInput[],
	batches: CandidateBatch[],
	target: SlotRef
): ResolvedItem[] => {
	const free = new Map(batches.map((b) => [b.id, b.free]));
	const usable = batches
		.filter(
			(b) =>
				isAfterCook({ date: b.cookedOn, slot: b.cookSlot ?? 'breakfast' }, target) &&
				!isPastEatBy(b.eatBy, target.date)
		)
		.sort(byEatBy);
	return items.map((item): ResolvedItem => {
		if (item.kind === 'food') {
			return { kind: 'food', foodId: item.foodId, amount: item.amount, unit: item.unit };
		}
		const { recipeId, servings } = item;
		const batch = usable.find((b) => b.recipeId === recipeId && (free.get(b.id) ?? 0) >= servings);
		if (!batch) return { kind: 'cook', recipeId, servings };
		free.set(batch.id, (free.get(batch.id) ?? 0) - servings);
		return { kind: 'leftover', recipeId, batchId: batch.id, servings };
	});
};
