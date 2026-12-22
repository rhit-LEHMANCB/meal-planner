import { describe, expect, it } from 'vitest';
import { EMPTY_FOOD_FORM } from './food-form';
import { labelToForm, type LabelRead } from './label-import';

const granola: LabelRead = {
	kind: 'us',
	productName: null,
	servingAmount: '2/3',
	servingUnit: 'cup',
	servingGrams: 55,
	servingMl: null,
	severalColumns: false,
	values: { kcal: 230, fatG: 8, carbsG: 37, proteinG: 3, sodiumMg: 160, transFatG: 0 },
	lessThan: [],
	unreadable: []
};

const fill = (label: Partial<LabelRead>, typed = EMPTY_FOOD_FORM) => {
	const r = labelToForm({ ...granola, ...label }, typed);
	if (!r.ok) throw new Error(r.reason);
	return {
		...r.values,
		notices: r.notices.map((n) => n.kind),
		texts: r.notices.map((n) => n.text)
	};
};

describe('labelToForm', () => {
	it('fills the form per serving, with 0 as 0 and unprinted values blank', () => {
		expect(fill({})).toMatchObject({
			name: '',
			mode: 'serving',
			servingGrams: '55',
			servingName: '2/3 cup',
			values: { kcal: '230', fatG: '8', sodiumMg: '160', transFatG: '0', potassiumMg: '' },
			notices: []
		});
	});

	it('keeps a typed name and units, and replaces every number', () => {
		const typed = {
			...EMPTY_FOOD_FORM,
			name: 'Oat granola',
			mode: 'per100' as const,
			values: { kcal: '999', ironMg: '5' },
			units: [{ name: 'scoop', grams: '30' }]
		};
		expect(fill({ productName: 'Brand X' }, typed)).toMatchObject({
			name: 'Oat granola',
			mode: 'serving',
			values: { kcal: '230', ironMg: '' },
			units: typed.units
		});
	});

	it('uses a visible product name, cut to the form’s limit', () => {
		expect(fill({ productName: 'Kirkland Bar' }).name).toBe('Kirkland Bar');
		expect(fill({ productName: 'x'.repeat(200) }).name).toHaveLength(120);
	});

	it.each([
		['1', 'bottle', '1 bottle'],
		['1', 'bar (60g)', '1 bar'],
		['about 12', 'chips', '12 chips'],
		['1 bottle', 'bottle', '1 bottle'],
		['1 bottle (355 mL)', 'bottle', '1 bottle'],
		['1', '1 bottle', '1 bottle'],
		['2/3 cup', 'cup', '2/3 cup'],
		['2/3 cup', '2/3 cup', '2/3 cup'],
		['1 1/2', 'cups', '1 1/2 cups'],
		['1', '100 calorie pack', '1 100 calorie pack'],
		['4', 'oz', ''],
		['240', 'mL', ''],
		['1', 'a very long household measure', ''],
		['2-3', 'cookies', ''],
		[null, 'bar', ''],
		['1', null, '']
	])('names the serving "%s" "%s" as "%s"', (servingAmount, servingUnit, name) => {
		expect(fill({ servingAmount, servingUnit }).servingName).toBe(name);
	});

	it('counts 1 mL as 1 g only when no grams are printed', () => {
		expect(fill({ servingGrams: null, servingMl: 355 })).toMatchObject({
			servingGrams: '355',
			notices: ['volume']
		});
		expect(fill({ servingGrams: 245, servingMl: 240 })).toMatchObject({
			servingGrams: '245',
			notices: []
		});
		expect(fill({ servingGrams: null })).toMatchObject({ servingGrams: '', notices: ['serving'] });
	});

	it('points out several columns', () => {
		expect(fill({ severalColumns: true }).notices).toEqual(['columns']);
	});

	it('names unreadable and "less than" values', () => {
		const r = fill({
			values: { ...granola.values, sodiumMg: null },
			unreadable: ['sodiumMg', 'vitaminDUg'],
			lessThan: ['fiberG']
		});
		expect(r.notices).toEqual(['unreadable', 'less-than']);
		expect(r.texts[0]).toContain('sodium, vitamin D.');
		expect(r.texts[1]).toContain('dietary fiber.');
		expect(r.values.sodiumMg).toBe('');
	});

	it('names a missing required value once', () => {
		const values = { ...granola.values, fatG: null, proteinG: null };
		expect(fill({ values, lessThan: ['proteinG'], unreadable: ['fatG'] }).texts).toEqual([
			expect.stringContaining('total fat.'),
			expect.stringContaining('protein.')
		]);
		expect(fill({ values }).texts[0]).toContain('total fat, protein.');
	});

	it('flags calories far from the macros, but not label rounding', () => {
		expect(fill({ values: { ...granola.values, kcal: 23 } }).notices).toEqual(['mismatch']);
		expect(fill({ values: { kcal: 5, fatG: 0, carbsG: 1, proteinG: 0 } }).notices).toEqual([]);
	});

	it('refuses what is not a readable US label', () => {
		const reason = (l: Partial<LabelRead>) => labelToForm({ ...granola, ...l }, EMPTY_FOOD_FORM);
		expect(reason({ kind: 'none' })).toEqual({ ok: false, reason: 'no-label' });
		expect(reason({ kind: 'other' })).toEqual({ ok: false, reason: 'not-us' });
		expect(reason({ values: { sodiumMg: 1 } })).toEqual({ ok: false, reason: 'unreadable' });
	});
});
