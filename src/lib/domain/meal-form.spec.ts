import { describe, expect, it } from 'vitest';
import { parseAddMealForm, parseMealForm, parseSaveSlotForm } from './meal-form';

const F = '11111111-1111-4111-8111-111111111111';
const R = '22222222-2222-4222-8222-222222222222';

const form = (name: string, rows: [string, string, string, string][] = []) => {
	const data = new FormData();
	data.set('name', name);
	for (const [kind, ref, amount, unit] of rows) {
		data.append('itemKind', kind);
		data.append('itemRef', ref);
		data.append('itemAmount', amount);
		data.append('itemUnit', unit);
	}
	return data;
};

const fields = (values: Record<string, string>) => {
	const data = new FormData();
	for (const [k, v] of Object.entries(values)) data.set(k, v);
	return data;
};

describe('parseMealForm', () => {
	it('reads foods and recipes in order', () => {
		expect(
			parseMealForm(
				form(' Usual breakfast ', [
					['food', F, '1.5', 'cup'],
					['recipe', R, '1', '']
				])
			)
		).toEqual({
			ok: true,
			value: {
				name: 'Usual breakfast',
				items: [
					{ kind: 'food', foodId: F, amount: 1.5, unit: 'cup' },
					{ kind: 'recipe', recipeId: R, servings: 1 }
				]
			}
		});
	});

	it('needs a name of at most 120 characters and an item', () => {
		expect(parseMealForm(form(''))).toEqual({
			ok: false,
			errors: { name: 'Enter a name.', items: 'Add at least one item.' },
			itemErrors: {}
		});
		expect(parseMealForm(form('x'.repeat(121), [['food', F, '1', 'g']]))).toMatchObject({
			errors: { name: expect.stringContaining('120') }
		});
		expect(parseMealForm(form('x'.repeat(120), [['food', F, '1', 'g']])).ok).toBe(true);
	});

	it('takes 30 items and refuses 31', () => {
		const rows = (n: number) =>
			Array.from({ length: n }, (): [string, string, string, string] => ['food', F, '1', 'g']);
		expect(parseMealForm(form('A', rows(30))).ok).toBe(true);
		expect(parseMealForm(form('A', rows(31)))).toMatchObject({
			ok: false,
			errors: { items: expect.stringContaining('30') }
		});
	});

	it('reports each wrong row at its place', () => {
		expect(
			parseMealForm(
				form('A', [
					['food', F, '0', 'g'],
					['food', F, '1', 'g'],
					['recipe', R, '1.5', ''],
					['recipe', R, '100', ''],
					['food', 'nope', '0.0001', '']
				])
			)
		).toMatchObject({
			ok: false,
			errors: {},
			itemErrors: {
				0: { amount: 'Enter an amount greater than 0.' },
				2: { amount: 'Enter a whole number from 1 to 99.' },
				3: { amount: 'Enter a whole number from 1 to 99.' },
				4: { item: expect.any(String), amount: expect.any(String), unit: 'Choose a unit.' }
			}
		});
	});
});

describe('slot forms', () => {
	const where = { date: '2030-01-07', slot: 'breakfast' };

	it('reads a meal to add', () => {
		expect(parseAddMealForm(fields({ ...where, mealId: F }))).toEqual({
			ok: true,
			value: { ...where, mealId: F }
		});
		expect(parseAddMealForm(fields({ date: 'x', slot: 'brunch', mealId: '' }))).toEqual({
			ok: false,
			errors: { date: 'Pick a day.', slot: 'Pick a meal.', mealId: 'Choose a meal.' }
		});
	});

	it('reads a slot to save', () => {
		expect(parseSaveSlotForm(fields({ ...where, name: ' Usual ' }))).toEqual({
			ok: true,
			value: { ...where, name: 'Usual' }
		});
		expect(parseSaveSlotForm(fields({ ...where, name: ' ' }))).toEqual({
			ok: false,
			errors: { name: 'Enter a name.' }
		});
	});
});
