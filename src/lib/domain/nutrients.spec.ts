import { describe, expect, it } from 'vitest';
import { EXTRA_KEYS, EXTRA_NUTRIENTS, extraByKey } from './nutrients';

describe('nutrient registry', () => {
	it('lists the US label extras in panel order with their units', () => {
		expect(EXTRA_NUTRIENTS.map((n) => `${n.label} (${n.unit})`)).toEqual([
			'Saturated fat (g)',
			'Trans fat (g)',
			'Cholesterol (mg)',
			'Sodium (mg)',
			'Dietary fiber (g)',
			'Total sugars (g)',
			'Added sugars (g)',
			'Vitamin D (µg)',
			'Calcium (mg)',
			'Iron (mg)',
			'Potassium (mg)'
		]);
	});

	it('nests parts under their totals', () => {
		expect(extraByKey('satFatG').parent).toBe('fatG');
		expect(extraByKey('fiberG').parent).toBe('carbsG');
		expect(extraByKey('addedSugarsG').parent).toBe('sugarsG');
		expect(extraByKey('sodiumMg').parent).toBeNull();
	});

	it('has unique keys, columns and USDA ids', () => {
		for (const field of ['key', 'column', 'usdaId'] as const) {
			expect(new Set(EXTRA_NUTRIENTS.map((n) => n[field])).size).toBe(EXTRA_KEYS.length);
		}
	});
});
