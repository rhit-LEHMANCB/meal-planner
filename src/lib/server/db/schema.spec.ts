import { getTableColumns } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { EXTRA_NUTRIENTS } from '$lib/domain/nutrients';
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
