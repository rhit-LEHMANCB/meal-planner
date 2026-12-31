import { beforeEach, describe, expect, it, vi } from 'vitest';

const plan = vi.hoisted(() => ({ getWeek: vi.fn(), listBatches: vi.fn(), addMeal: vi.fn() }));
const meals = vi.hoisted(() => ({ list: vi.fn(), create: vi.fn() }));
const nutrition = vi.hoisted(() => ({
	plannedNutrition: vi.fn(),
	logsForWeek: vi.fn(),
	mealOptions: vi.fn()
}));
const recipes = vi.hoisted(() => ({ list: vi.fn() }));

vi.mock('$lib/server/plan', () => ({ getPlanStore: () => plan }));
vi.mock('$lib/server/nutrition', () => ({ getNutritionStore: () => nutrition }));
vi.mock('$lib/server/recipes', () => ({ getRecipeStore: () => recipes }));

vi.mock('$lib/server/meals', () => ({ getMealStore: () => meals }));

import { actions, load } from './+page.server';

const MON = '2030-02-04';
const TUE = '2030-02-05';

beforeEach(() => {
	vi.clearAllMocks();
	plan.getWeek.mockResolvedValue([{ id: 'e1' }]);
	plan.listBatches.mockResolvedValue([]);
	recipes.list.mockResolvedValue([]);
	meals.list.mockResolvedValue([]);
	nutrition.mealOptions.mockResolvedValue([]);
	nutrition.plannedNutrition.mockResolvedValue([
		{
			date: MON,
			nutrition: {
				macros: { kcal: 395, proteinG: 0, carbsG: 0, fatG: 0 },
				partial: true,
				part: 'planned'
			}
		}
	]);
	// A logged entry on Tuesday must never show on the plan.
	nutrition.logsForWeek.mockResolvedValue([
		{
			id: 'l1',
			date: TUE,
			slot: null,
			label: 'Apple',
			macros: { kcal: 95, proteinG: 0, carbsG: 0, fatG: 0 }
		}
	]);
});

describe('plan load day totals', () => {
	it('totals planned entries only, and leaves days without entries out', async () => {
		const data = await load({
			locals: { userID: 'alice' } as App.Locals,
			url: new URL(`http://localhost/plan?week=${MON}`)
		} as never);
		expect(nutrition.plannedNutrition).toHaveBeenCalledWith('alice', [{ id: 'e1' }]);
		expect(data.dayKcal).toEqual({ [MON]: { kcal: 395, partial: true } });
		expect(nutrition.logsForWeek).not.toHaveBeenCalled();
	});
});

const ID = '33333333-3333-4333-8333-333333333333';
const post = (fields: Record<string, string>, userID: string | null = 'alice') => {
	const body = new FormData();
	for (const [k, v] of Object.entries(fields)) body.set(k, v);
	return {
		locals: { userID },
		request: new Request('http://localhost/plan', { method: 'POST', body })
	} as never;
};
const where = { date: TUE, slot: 'breakfast' };

describe('addMeal', () => {
	it('adds the meal for the user', async () => {
		plan.addMeal.mockResolvedValue({ ok: true });
		expect(await actions.addMeal(post({ ...where, mealId: ID }))).toEqual({
			action: 'addMeal',
			ok: true
		});
		expect(plan.addMeal).toHaveBeenCalledWith('alice', { ...where, mealId: ID });
	});

	it.each([
		[{ reason: 'bad_unit', item: 'Protein bar' }, 409, 'Protein bar'],
		[{ reason: 'empty' }, 409, 'no items left'],
		[{ reason: 'not_found' }, 404, 'no longer available'],
		[{ reason: 'changed' }, 409, 'Nothing was added']
	])('explains a refusal: %o', async (refusal, status, message) => {
		plan.addMeal.mockResolvedValue({ ok: false, ...refusal });
		expect(await actions.addMeal(post({ ...where, mealId: ID }))).toMatchObject({
			status,
			data: { errors: { mealId: expect.stringContaining(message) } }
		});
	});

	it('refuses a missing meal and signed-out requests', async () => {
		expect(await actions.addMeal(post(where))).toMatchObject({ status: 400 });
		await expect(actions.addMeal(post({ ...where, mealId: ID }, null))).rejects.toMatchObject({
			status: 303
		});
		expect(plan.addMeal).not.toHaveBeenCalled();
	});
});

describe('saveMeal', () => {
	const entry = { date: TUE, slot: 'breakfast', kind: 'food', title: 'Egg', foodId: 'f1' };
	const egg = { ...entry, amount: 2, unit: 'each' };

	it('saves only that slot, read on the server', async () => {
		plan.getWeek.mockResolvedValue([
			{ ...egg, slot: 'lunch', foodId: 'other' },
			egg,
			{ ...egg, kind: 'cook', foodId: null, recipeId: 'r1', servings: 2 }
		]);
		meals.create.mockResolvedValue({ ok: true, value: ID });
		expect(await actions.saveMeal(post({ ...where, name: 'Usual' }))).toMatchObject({ ok: true });
		expect(plan.getWeek).toHaveBeenCalledWith('alice', MON);
		expect(meals.create).toHaveBeenCalledWith('alice', {
			name: 'Usual',
			items: [
				{ kind: 'food', foodId: 'f1', amount: 2, unit: 'each' },
				{ kind: 'recipe', recipeId: 'r1', servings: 2 }
			]
		});
	});

	it('needs a name and a slot with 1 to 30 entries', async () => {
		expect(await actions.saveMeal(post({ ...where, name: '' }))).toMatchObject({
			status: 400,
			data: { errors: { name: 'Enter a name.' } }
		});
		plan.getWeek.mockResolvedValue([]);
		expect(await actions.saveMeal(post({ ...where, name: 'A' }))).toMatchObject({ status: 409 });
		plan.getWeek.mockResolvedValue(Array.from({ length: 31 }, () => egg));
		expect(await actions.saveMeal(post({ ...where, name: 'A' }))).toMatchObject({ status: 400 });
		expect(meals.create).not.toHaveBeenCalled();
	});

	it('names an entry it cannot save, and the limit', async () => {
		plan.getWeek.mockResolvedValue([egg]);
		meals.create.mockResolvedValue({
			ok: false,
			reason: 'bad_items',
			itemErrors: { 0: { unit: 'x' } }
		});
		expect(await actions.saveMeal(post({ ...where, name: 'A' }))).toMatchObject({
			data: { errors: { form: expect.stringContaining('Egg') } }
		});
		meals.create.mockResolvedValue({ ok: false, reason: 'too_many' });
		expect(await actions.saveMeal(post({ ...where, name: 'A' }))).toMatchObject({
			data: { errors: { form: expect.stringContaining('100') } }
		});
	});
});
