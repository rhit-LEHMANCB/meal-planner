import { describe, expect, it } from 'vitest';
import { foodToFormValues, parseFoodForm, servingLabel } from './food-form';

const form = (fields: Record<string, string>, units: [string, string][] = []) => {
	const data = new FormData();
	for (const [k, v] of Object.entries(fields)) data.set(k, v);
	for (const [name, grams] of units) {
		data.append('unitName', name);
		data.append('unitGrams', grams);
	}
	return data;
};

const bar = {
	name: 'Protein bar',
	mode: 'serving',
	servingGrams: '60',
	servingName: '1 bar',
	kcal: '230',
	proteinG: '20',
	carbsG: '25',
	fatG: '8',
	sodiumMg: '300'
};

describe('parseFoodForm', () => {
	it('converts a label per serving to per 100 g and makes the serving a unit', () => {
		const r = parseFoodForm(form({ ...bar, servingName: 'bar' }));
		expect(r.ok).toBe(true);
		if (!r.ok) return;
		expect(r.value).toMatchObject({
			name: 'Protein bar',
			servingGrams: 60,
			servingName: 'bar',
			kcalPer100g: 383.33,
			proteinPer100g: 33.33,
			carbsPer100g: 41.67,
			fatPer100g: 13.33,
			units: [{ unit: 'bar', grams: 60 }]
		});
		expect(r.value.extras.sodiumMg).toBe(500);
		expect(r.value.extras.fiberG).toBeNull();
	});

	it('takes the unit from a serving written with a count', () => {
		const r = parseFoodForm(form(bar));
		expect(r.ok && [r.value.servingName, r.value.units]).toEqual([
			'bar',
			[{ unit: 'bar', grams: 60 }]
		]);
	});

	it.each([
		['2/3 cup', '55', 'cup', 82.5],
		['2 cookies', '30', 'cookie', 15],
		['1 1/2 cups', '90', 'cup', 60],
		['½ cup', '60', 'cup', 120],
		['3 mini brownies', '45', 'mini brownie', 15],
		['12 crackers', '30', 'cracker', 2.5],
		['1,5 cups', '90', 'cup', 60],
		['8 fl oz', '240', 'fl oz', 30],
		['0.25 pizza', '140', 'pizza', 560]
	])('weighs one unit of a "%s" serving of %s g', (servingName, servingGrams, unit, grams) => {
		const r = parseFoodForm(form({ ...bar, servingName, servingGrams }));
		expect(r.ok && [r.value.servingName, r.value.units]).toEqual([servingName, [{ unit, grams }]]);
		if (!r.ok) return;
		// Reopened and saved unchanged, nothing changes.
		const reopened = foodToFormValues(r.value);
		expect(reopened).toMatchObject({ servingName, servingGrams, units: [] });
		const again = parseFoodForm(
			form({ ...reopened.values, name: 'x', mode: 'serving', servingName, servingGrams })
		);
		expect(again.ok && again.value).toEqual({ ...r.value, name: 'x' });
	});

	it('keeps a serving saved before amounts counted, until it is changed', () => {
		const saved = {
			name: 'Granola',
			servingGrams: 55,
			servingName: 'cup',
			kcalPer100g: 418.18,
			proteinPer100g: 5.45,
			carbsPer100g: 67.27,
			fatPer100g: 14.55,
			extras: {},
			units: [{ unit: 'cup', grams: 55 }]
		};
		const values = foodToFormValues(saved);
		expect(values).toMatchObject({ servingName: 'cup', units: [] });
		const r = parseFoodForm(
			form({
				...values.values,
				name: 'Granola',
				mode: 'serving',
				servingName: values.servingName,
				servingGrams: values.servingGrams
			})
		);
		expect(r.ok && [r.value.servingName, r.value.units]).toEqual(['cup', saved.units]);
	});

	it.each(['½ cup', '1/2 cups', '1½ cups'])(
		'keeps a serving saved earlier with its whole name as the unit: "%s"',
		(servingName) => {
			const saved = {
				name: 'x',
				servingGrams: 55,
				servingName,
				kcalPer100g: 400,
				proteinPer100g: 10,
				carbsPer100g: 60,
				fatPer100g: 10,
				extras: {},
				units: [
					{ unit: servingName, grams: 55 },
					{ unit: 'cup', grams: 110 }
				]
			};
			const values = foodToFormValues(saved);
			const r = parseFoodForm(
				form(
					{ ...values.values, name: 'x', mode: 'serving', servingName, servingGrams: '55' },
					values.units.map((u): [string, string] => [u.name, u.grams])
				)
			);
			expect(r.ok && [r.value.servingName, r.value.units]).toEqual([servingName, saved.units]);
		}
	);

	it('moves a whole-name unit along with its serving size, and leaves it when renamed', () => {
		const save = (servingName: string, servingGrams: string) => {
			const r = parseFoodForm(
				form({ ...bar, servingName, servingGrams }, [
					['½ cup', '55'],
					['cup', '110']
				])
			);
			return r.ok ? r.value.units : r.errors;
		};
		expect(save('½ cup', '60')).toEqual([
			{ unit: '½ cup', grams: 60 },
			{ unit: 'cup', grams: 110 }
		]);
		expect(save('1 bowl', '80')).toEqual([
			{ unit: 'bowl', grams: 80 },
			{ unit: '½ cup', grams: 55 },
			{ unit: 'cup', grams: 110 }
		]);
	});

	it('rounds the serving size as stored, so the unit reopens hidden', () => {
		const r = parseFoodForm(form({ ...bar, servingName: '1/2 cup', servingGrams: '100.004' }));
		if (!r.ok) throw new Error('invalid');
		expect([r.value.servingGrams, r.value.units]).toEqual([100, [{ unit: 'cup', grams: 200 }]]);
		expect(foodToFormValues(r.value).units).toEqual([]);
		expect(parseFoodForm(form({ ...bar, servingGrams: '0.001' })).ok).toBe(false);
	});

	it('shows a unit that only shares the serving unit’s name', () => {
		const values = foodToFormValues({
			name: 'x',
			servingGrams: 50,
			servingName: '1/2 cup',
			kcalPer100g: 1,
			proteinPer100g: 1,
			carbsPer100g: 1,
			fatPer100g: 1,
			extras: {},
			units: [{ unit: 'cup', grams: 90 }]
		});
		expect(values.units).toEqual([{ name: 'cup', grams: '90' }]);
	});

	it.each(['0 cups', '0.000001 cup', '4 oz'])('refuses the serving name "%s"', (servingName) => {
		const r = parseFoodForm(form({ ...bar, servingName }));
		expect(!r.ok && Object.keys(r.errors)).toEqual(['servingName']);
	});

	it('labels a serving with its amount', () => {
		expect(['bar', '2/3 cup', '1,5 cups'].map(servingLabel)).toEqual([
			'1 bar',
			'2/3 cup',
			'1,5 cups'
		]);
	});

	it('takes per-100 g values as they are, with an optional serving', () => {
		const r = parseFoodForm(
			form({
				name: 'Greek yogurt',
				mode: 'per100',
				kcal: '97',
				proteinG: '9',
				carbsG: '4',
				fatG: '5'
			})
		);
		expect(r.ok && r.value).toMatchObject({ kcalPer100g: 97, servingGrams: null, units: [] });
	});

	it('requires the four core values and a serving size in serving mode', () => {
		const r = parseFoodForm(form({ name: 'x', mode: 'serving', kcal: '1' }));
		expect(!r.ok && Object.keys(r.errors).sort()).toEqual([
			'carbsG',
			'fatG',
			'proteinG',
			'servingGrams'
		]);
	});

	it('refuses negative or text values next to the field', () => {
		const r = parseFoodForm(form({ ...bar, proteinG: '-1', fiberG: 'lots' }));
		expect(!r.ok && r.errors).toMatchObject({
			proteinG: expect.any(String),
			fiberG: expect.any(String)
		});
	});

	it('refuses a part larger than its total', () => {
		const fat = parseFoodForm(form({ ...bar, satFatG: '10' }));
		expect(!fat.ok && fat.errors.satFatG).toBe('Saturated fat cannot be more than total fat.');
		const sugar = parseFoodForm(form({ ...bar, sugarsG: '30' }));
		expect(!sugar.ok && sugar.errors.sugarsG).toBe(
			'Total sugars cannot be more than total carbohydrate.'
		);
		const added = parseFoodForm(form({ ...bar, sugarsG: '5', addedSugarsG: '6' }));
		expect(!added.ok && added.errors.addedSugarsG).toBeTruthy();
	});

	it('refuses values too high per 100 g once converted', () => {
		const r = parseFoodForm(form({ ...bar, servingGrams: '10', kcal: '230' }));
		expect(!r.ok && r.errors.kcal).toContain('per 100 g');
	});

	it('normalises units and refuses duplicates, weight units and bad weights', () => {
		const ok = parseFoodForm(
			form({ ...bar, servingName: '' }, [
				['Tablespoon', '15'],
				['Scoop', '32']
			])
		);
		expect(ok.ok && ok.value.units).toEqual([
			{ unit: 'tbsp', grams: 15 },
			{ unit: 'scoop', grams: 32 }
		]);
		const bad = parseFoodForm(
			form({ ...bar, servingName: 'bar' }, [
				['scoop', '32'],
				['Scoop', '30'],
				['oz', '28'],
				['cup', '0'],
				['bar', '50']
			])
		);
		expect(!bad.ok && bad.errors).toMatchObject({
			'unit-1': 'There is already a unit "scoop".',
			'unit-2': '"oz" is already a weight unit.',
			'unit-3': expect.any(String),
			servingName: 'There is already a unit "bar" below.'
		});
	});

	it('drops a serving name without a serving size', () => {
		const r = parseFoodForm(
			form({
				...bar,
				mode: 'per100',
				servingGrams: '',
				kcal: '400',
				proteinG: '30',
				carbsG: '40',
				fatG: '10',
				sodiumMg: ''
			})
		);
		expect(r.ok && [r.value.servingName, r.value.units]).toEqual([null, []]);
	});

	it('ignores fully blank unit rows', () => {
		const r = parseFoodForm(form({ ...bar }, [['', '']]));
		expect(r.ok).toBe(true);
	});
});

describe('foodToFormValues precision', () => {
	it('keeps small values instead of rounding them to 0', () => {
		const values = foodToFormValues({
			name: 'x',
			servingGrams: 30,
			servingName: null,
			kcalPer100g: 100,
			proteinPer100g: 1,
			carbsPer100g: 1,
			fatPer100g: 1,
			extras: { ironMg: 0.0123, transFatG: 0.082 },
			units: [{ unit: 'g', grams: 1 }]
		});
		// The shortest numbers that save back to the stored 0.012 and 0.082 per 100 g; never 0.
		expect(values.values.ironMg).toBe('0.0037');
		expect(values.values.transFatG).toBe('0.0246');
	});
});

describe('foodToFormValues drift', () => {
	it('shows a label entered per serving as typed, despite the stored 2-decimal rounding', () => {
		const values = foodToFormValues({
			name: 'Protein bar',
			servingGrams: 60,
			servingName: 'bar',
			kcalPer100g: 383.33,
			proteinPer100g: 33.33,
			carbsPer100g: 41.67,
			fatPer100g: 13.33,
			extras: { sodiumMg: 500 },
			units: []
		});
		expect(values.values).toMatchObject({
			kcal: '230',
			proteinG: '20',
			carbsG: '25',
			fatG: '8',
			sodiumMg: '300'
		});
	});
});

describe('foodToFormValues', () => {
	it('shows a food per serving and keeps the serving unit out of the unit list', () => {
		const values = foodToFormValues({
			name: 'Protein bar',
			servingGrams: 60,
			servingName: 'bar',
			kcalPer100g: 383.333,
			proteinPer100g: 33.333,
			carbsPer100g: 41.667,
			fatPer100g: 13.333,
			extras: { sodiumMg: 500, fiberG: null },
			units: [
				{ unit: 'bar', grams: 60 },
				{ unit: 'box', grams: 360 }
			]
		});
		expect(values).toMatchObject({
			mode: 'serving',
			servingGrams: '60',
			servingName: 'bar',
			values: { kcal: '230', proteinG: '20', sodiumMg: '300', fiberG: '' },
			units: [{ name: 'box', grams: '360' }]
		});
	});
});

describe('saving an unchanged edit form', () => {
	const toForm = (values: ReturnType<typeof foodToFormValues>) => {
		const data = new FormData();
		data.set('name', values.name);
		data.set('mode', values.mode);
		data.set('servingGrams', values.servingGrams);
		data.set('servingName', values.servingName);
		for (const [k, v] of Object.entries(values.values)) data.set(k, v ?? '');
		for (const u of values.units) {
			data.append('unitName', u.name);
			data.append('unitGrams', u.grams);
		}
		return data;
	};
	const roundTrip = (food: Parameters<typeof foodToFormValues>[0]) => {
		const r = parseFoodForm(toForm(foodToFormValues(food)));
		if (!r.ok) throw new Error(JSON.stringify(r.errors));
		return r.value;
	};

	it('keeps per-100 g values with 2 or 3 decimals exactly', () => {
		const food = {
			name: 'Seeds',
			servingGrams: null,
			servingName: null,
			kcalPer100g: 523.4,
			proteinPer100g: 12.34,
			carbsPer100g: 30.01,
			fatPer100g: 15.25,
			extras: { sodiumMg: 523.4, ironMg: 0.004, transFatG: 0.082 },
			units: []
		};
		const after = roundTrip(food);
		expect(after).toMatchObject({ kcalPer100g: 523.4, proteinPer100g: 12.34, fatPer100g: 15.25 });
		expect(after.extras).toMatchObject({ sodiumMg: 523.4, ironMg: 0.004, transFatG: 0.082 });
	});

	it('keeps a per-serving label within storage rounding', () => {
		const food = {
			name: 'Bar',
			servingGrams: 60,
			servingName: 'bar',
			kcalPer100g: 383.33,
			proteinPer100g: 20.57,
			carbsPer100g: 41.67,
			fatPer100g: 13.33,
			extras: { sodiumMg: 500 },
			units: [{ unit: 'bar', grams: 60 }]
		};
		const shown = foodToFormValues(food).values;
		expect(shown).toMatchObject({ kcal: '230', proteinG: '12.34', fatG: '8', sodiumMg: '300' });
		const after = roundTrip(food);
		expect(after.kcalPer100g).toBeCloseTo(383.33, 2);
		expect(after.proteinPer100g).toBeCloseTo(20.57, 2);
	});
});

describe('every stored value survives an unchanged save', () => {
	const r = (n: number, d: number) => Math.round(n * 10 ** d) / 10 ** d;
	/** What the database keeps after an unchanged edit form is saved. */
	const resaved = (field: 'kcal' | 'ironMg', stored: number, servingGrams: number | null) => {
		const food = {
			name: 'x',
			servingGrams,
			servingName: null,
			kcalPer100g: field === 'kcal' ? stored : 100,
			proteinPer100g: 1,
			carbsPer100g: 1,
			fatPer100g: 1,
			extras: field === 'ironMg' ? { ironMg: stored } : {},
			units: []
		};
		const values = foodToFormValues(food);
		const data = new FormData();
		data.set('name', 'x');
		data.set('mode', values.mode);
		data.set('servingGrams', values.servingGrams);
		for (const [k, v] of Object.entries(values.values)) data.set(k, v ?? '');
		const parsed = parseFoodForm(data);
		if (!parsed.ok) throw new Error(JSON.stringify(parsed.errors));
		return field === 'kcal'
			? r(parsed.value.kcalPer100g, 2)
			: r(parsed.value.extras.ironMg ?? NaN, 3);
	};

	it('for the core four at every 0.01 up to 900, across serving sizes', () => {
		const drifted: string[] = [];
		for (const g of [null, 1, 7, 20, 28, 30, 40, 45, 50, 60, 100, 113, 250, 454]) {
			// Every 0.01 for a few common sizes, a coarser prime step for the rest to keep it fast.
			for (let cents = 0; cents <= 90000; cents += g === null || g === 30 || g === 60 ? 1 : 13) {
				const stored = cents / 100;
				const after = resaved('kcal', stored, g);
				if (after !== stored) drifted.push(`${g} g: ${stored} -> ${after}`);
			}
		}
		expect(drifted.slice(0, 5)).toEqual([]);
	}, 60_000);

	it('for extras at every 0.001 up to 50, across serving sizes', () => {
		const drifted: string[] = [];
		for (const g of [null, 7, 28, 30, 60, 250]) {
			for (let milli = 0; milli <= 50000; milli += 3) {
				const stored = milli / 1000;
				const after = resaved('ironMg', stored, g);
				if (after !== stored) drifted.push(`${g} g: ${stored} -> ${after}`);
			}
		}
		expect(drifted.slice(0, 5)).toEqual([]);
	}, 60_000);

	it('still shows clean label numbers', () => {
		const values = foodToFormValues({
			name: 'Bar',
			servingGrams: 60,
			servingName: 'bar',
			kcalPer100g: 383.33,
			proteinPer100g: 33.33,
			carbsPer100g: 41.67,
			fatPer100g: 13.33,
			extras: { sodiumMg: 500, ironMg: 0.123 },
			units: []
		}).values;
		expect(values).toMatchObject({
			kcal: '230',
			proteinG: '20',
			carbsG: '25',
			fatG: '8',
			sodiumMg: '300'
		});
	});
});
