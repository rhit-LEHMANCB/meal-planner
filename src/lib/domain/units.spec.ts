import { describe, expect, it } from 'vitest';
import { offeredUnits, toGrams } from './units';

describe('toGrams', () => {
	it('converts weight units directly', () => {
		expect(toGrams(2, 'kg')).toBe(2000);
		expect(toGrams(1, 'lb')).toBeCloseTo(453.592);
	});

	it('uses the per-food conversion for volume and count units', () => {
		expect(toGrams(2, 'cup', { cup: 120 })).toBe(240);
		expect(toGrams(3, null, { each: 110 })).toBe(330);
	});

	it('returns null when the unit is unknown for the food', () => {
		expect(toGrams(1, 'pinch')).toBeNull();
	});

	it('works out a volume from another volume the food has', () => {
		expect(toGrams(2, 'tbsp', { cup: 125 })).toBeCloseTo(15.6, 1);
		expect(toGrams(1, 'cup', { tbsp: 15 })).toBeCloseTo(240, 0);
		expect(toGrams(250, 'ml', { cup: 244 })).toBeCloseTo(257.8, 1);
		expect(toGrams(1, 'cup', { each: 110 })).toBeNull();
	});

	it('prefers the exact unit, then the closest in size', () => {
		expect(toGrams(1, 'tsp', { cup: 220, tsp: 3 })).toBe(3);
		expect(toGrams(1, 'tsp', { cup: 24, tbsp: 2.65 })).toBeCloseTo(0.883, 3);
	});

	it('ignores inherited object keys as units', () => {
		expect(toGrams(1, 'constructor')).toBeNull();
		expect(toGrams(1, 'toString', { cup: 120 })).toBeNull();
	});
});

describe('offeredUnits', () => {
	it('adds the common volumes only for a food with a volume', () => {
		expect(offeredUnits(['cup', 'stick'])).toEqual(['g', 'cup', 'stick', 'tsp', 'tbsp', 'ml']);
		expect(offeredUnits(['each'])).toEqual(['g', 'each']);
		expect(offeredUnits(['g'])).toEqual(['g']);
	});
});
