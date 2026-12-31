import { getTableColumns } from 'drizzle-orm';
import { getTableConfig, type PgTable } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';
import { EXTRA_NUTRIENTS } from '$lib/domain/nutrients';
import * as schema from './schema';
import { foodLog, foods } from './schema';

describe('schema matches the nutrient registry', () => {
	it.each([
		['foods', foods],
		['food_log', foodLog]
	] as const)('%s has a nullable column for every extra nutrient', (_name, table) => {
		const columns = getTableColumns(table) as Record<string, { name: string; notNull: boolean }>;
		for (const nutrient of EXTRA_NUTRIENTS) {
			expect(columns[nutrient.key]?.name).toBe(nutrient.column);
			expect(columns[nutrient.key]?.notNull).toBe(false);
		}
	});
});

describe('tables that reference foods', () => {
	it('are exactly the ones FoodStore.remove handles', () => {
		const referencing = (Object.values(schema) as unknown[])
			.filter((t): t is PgTable => typeof t === 'object' && t !== null && 'getSQL' in t)
			.flatMap((t) => {
				const config = getTableConfig(t);
				return config.foreignKeys.some((fk) => fk.reference().foreignTable === foods)
					? [config.name]
					: [];
			})
			.sort();
		// A new reference to foods must also be cleared in FoodStore.remove, or deleting a food fails.
		expect(referencing).toEqual([
			'food_log',
			'food_units',
			'grocery_items',
			'pantry_items',
			'planned_meals',
			'recipe_ingredients',
			// Its items go with the food through ON DELETE CASCADE.
			'saved_meal_items'
		]);
	});
});
