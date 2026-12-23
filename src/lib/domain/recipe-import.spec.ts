import { describe, expect, it } from 'vitest';
import { amountsMissing, caloriesOff } from './recipe-import';

const row = (amount: string, name = 'turkey', note = '') => ({
	raw: '',
	amount,
	unit: '',
	name,
	note
});

describe('amountsMissing', () => {
	it('is true when most ingredients that need an amount have none', () => {
		expect(amountsMissing([row(''), row(''), row('1')])).toBe(true);
		expect(amountsMissing([row(''), row('1')])).toBe(false);
		expect(amountsMissing([])).toBe(false);
	});

	it('ignores lines that need no amount', () => {
		expect(
			amountsMissing([row('', 'salt', 'to taste'), row('', 'oil', 'as needed'), row('1')])
		).toBe(false);
	});
});

describe('caloriesOff', () => {
	const printed = { calories: 750, proteinG: null, carbsG: null, fatG: null };
	it('reports only a clear difference', () => {
		expect(caloriesOff(700, printed)).toBeNull();
		expect(caloriesOff(450, printed)).toBe(-40);
		expect(caloriesOff(1125, printed)).toBe(50);
	});
});
