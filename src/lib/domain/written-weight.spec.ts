import { describe, expect, it } from 'vitest';
import { parseIngredientLine } from './ingredient-line';
import { writtenGrams, writtenSize } from './written-weight';

const OZ = 28.3495;

describe('writtenGrams', () => {
	it.each([
		[1, 'can', '15 oz', 15 * OZ],
		[2, 'cans', '15-ounce, drained', 30 * OZ],
		[2, 'cans', 'drained, 15 oz each', 30 * OZ],
		[2, 'cans', '30 oz total', 30 * OZ],
		[1, 'package', '1 1/2 lbs', 680.388],
		[4, null, '6 oz each', 24 * OZ],
		[4, null, 'about 2 lb', 907.184],
		[2, 'cup', '240 g', 240],
		[1, null, 'about 1,500 g, trimmed', 1500],
		[1, null, '15 oz can', 15 * OZ],
		[null, null, '200 g', 200]
	])('%s %s, %j', (quantity, unit, note, grams) => {
		expect(writtenGrams({ quantity, unit, name: 'x', note })).toBeCloseTo(grams, 2);
	});

	it.each([
		['2 14-oz bags frozen spinach', 28 * OZ],
		['2 16 oz boxes pasta', 32 * OZ],
		['2 (14 oz) cans tomatoes', 28 * OZ],
		['2 salmon fillets (6 oz each)', 12 * OZ],
		['4 chicken breasts (about 2 lb)', 907.184],
		['2 bags spinach (5 oz)', 10 * OZ],
		['2 boxes pasta, 16 oz', 32 * OZ],
		['1 cup flour (120 g)', 120]
	])('weighs the line %j', (line, grams) => {
		expect(writtenGrams(parseIngredientLine(line))).toBeCloseTo(grams, 2);
	});

	it.each([
		[3, 'tbsp', '6 oz can'],
		[3, 'tbsp', '6 oz'],
		[1.5, 'cups', '14 oz can'],
		[2, 'cloves', '4 oz jar']
	])('ignores the package %s %s come from, %j', (quantity, unit, note) => {
		expect(writtenGrams({ quantity, unit, name: 'x', note })).toBeNull();
	});

	it.each(['cut into 2 oz pieces', '14 fl oz', '0 g', 'diced', '6-8 oz', '', null])(
		'reads no weight from %j',
		(note) => {
			expect(writtenGrams({ quantity: 1, unit: null, name: 'x', note })).toBeNull();
		}
	);
});

describe('writtenSize', () => {
	it.each([
		['large eggs', null, null, 'large'],
		['Extra-large eggs', null, null, 'large'],
		['onion', 'each', 'medium', 'medium'],
		['onion', null, 'diced small', null],
		['onion', null, 'small dice', null],
		['potatoes', null, 'large chunks', null],
		['eggs', null, 'extra large, beaten', 'large'],
		['large shrimp', 'lb', null, null],
		['largemouth bass', null, null, null]
	])('%s / %s / %s', (name, unit, note, size) => {
		expect(writtenSize({ quantity: 1, unit, name, note })).toBe(size);
	});
});
