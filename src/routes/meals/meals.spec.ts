import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';

const store = vi.hoisted(() => ({
	list: vi.fn(),
	get: vi.fn(),
	exists: vi.fn(),
	create: vi.fn(),
	update: vi.fn(),
	remove: vi.fn()
}));
const nutrition = vi.hoisted(() => ({ mealOptions: vi.fn() }));
const recipes = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('$lib/server/meals', () => ({ getMealStore: () => store }));
vi.mock('$lib/server/nutrition', () => ({ getNutritionStore: () => nutrition }));
vi.mock('$lib/server/recipes', () => ({ getRecipeStore: () => recipes }));

import { load as listLoad } from './+page.server';
import ListPage from './+page.svelte';
import { actions as newActions, load as newLoad } from './new/+page.server';
import NewPage from './new/+page.svelte';
import { actions as mealActions, load as mealLoad } from './[id]/+page.server';
import MealPage from './[id]/+page.svelte';

const F = '11111111-1111-4111-8111-111111111111';
const ID = '33333333-3333-4333-8333-333333333333';
const ev = <T>(fields: Record<string, unknown>) => fields as unknown as T;
const locals = (userID: string | null = 'alice') => ({ userID }) as App.Locals;
const post = (name = 'Usual', amount = '2') => {
	const body = new FormData();
	const fields = { name, itemKind: 'food', itemRef: F, itemAmount: amount, itemUnit: 'each' };
	for (const [k, v] of Object.entries(fields)) body.append(k, v);
	return new Request('http://x/meals', { method: 'POST', body });
};
const thrown = async (fn: () => unknown) => {
	try {
		await fn();
	} catch (e) {
		return e as { status: number; location?: string };
	}
};
const html = (component: unknown, props: Record<string, unknown>) =>
	render(component as never, { props: props as never }).body.replace(/<!--.*?-->/g, '');

const egg = { kind: 'food', foodId: F, name: 'Egg', amount: 2, unit: 'each', units: ['g', 'each'] };
const granola = { kind: 'recipe', recipeId: F, name: 'Granola', servings: 1 };
const input = { name: 'Usual', items: [{ kind: 'food', foodId: F, amount: 2, unit: 'each' }] };

beforeEach(() => {
	vi.resetAllMocks();
	recipes.list.mockResolvedValue([{ id: 'r1', title: 'Granola', servings: 8 }]);
});

describe('My meals list', () => {
	it('shows each meal with its items and calories', async () => {
		store.list.mockResolvedValue([{ id: ID }]);
		nutrition.mealOptions.mockResolvedValue([
			{ id: ID, name: 'Usual', items: [egg, granola], kcal: 220.4, partial: true },
			{ id: 'm2', name: 'Emptied', items: [], kcal: 0, partial: false }
		]);
		const data = await listLoad(ev({ locals: locals() }));
		expect(nutrition.mealOptions).toHaveBeenCalledWith('alice', [{ id: ID }]);
		const out = html(ListPage, { data });
		expect(out).toContain('Egg · 2 each, Granola · 1 serving');
		expect(out).toContain('220 kcal · partial');
		expect(out).toContain('No items left');
	});

	it('explains meals when there are none', () => {
		const out = html(ListPage, { data: { meals: [] } });
		expect(out).toContain('You have no saved meals yet.');
		expect(out).toContain('Create your first meal');
	});

	it('sends signed-out visitors to sign in', async () => {
		const signIn = { status: 303, location: '/signin' };
		const signedOut = { locals: locals(null), params: { id: ID }, request: post() };
		for (const fn of [listLoad, newLoad, mealLoad, newActions.save, ...Object.values(mealActions)])
			expect(await thrown(() => fn(ev(signedOut)))).toMatchObject(signIn);
		expect(store.create).not.toHaveBeenCalled();
	});
});

describe('new meal', () => {
	it('renders the form', async () => {
		const out = html(NewPage, { data: await newLoad(ev({ locals: locals() })) });
		expect(out).toContain('Save meal');
		expect(out).toContain('Granola');
	});

	it('saves and goes to the list', async () => {
		store.create.mockResolvedValue({ ok: true, value: ID });
		expect(
			await thrown(() => newActions.save(ev({ locals: locals(), request: post() })))
		).toMatchObject({ status: 303, location: '/meals' });
		expect(store.create).toHaveBeenCalledWith('alice', input);
	});

	it('answers with errors and saves nothing', async () => {
		expect(await newActions.save(ev({ locals: locals(), request: post('', '0') }))).toMatchObject({
			status: 400,
			data: {
				errors: { name: 'Enter a name.' },
				itemErrors: { 0: { amount: 'Enter an amount greater than 0.' } }
			}
		});
		expect(store.create).not.toHaveBeenCalled();
	});

	it('passes on refused items and the limit', async () => {
		const itemErrors = { 0: { item: 'gone' } };
		store.create.mockResolvedValue({ ok: false, reason: 'bad_items', itemErrors });
		expect(await newActions.save(ev({ locals: locals(), request: post() }))).toMatchObject({
			status: 400,
			data: { itemErrors }
		});
		store.create.mockResolvedValue({ ok: false, reason: 'bad_items', itemErrors: {} });
		expect(await newActions.save(ev({ locals: locals(), request: post() }))).toMatchObject({
			data: { errors: { form: expect.stringContaining('Try again') } }
		});
		store.create.mockResolvedValue({ ok: false, reason: 'too_many' });
		expect(await newActions.save(ev({ locals: locals(), request: post() }))).toMatchObject({
			status: 409,
			data: { errors: { form: expect.stringContaining('100') } }
		});
	});
});

describe('one meal', () => {
	const at = (request = post()) => ev<never>({ locals: locals(), params: { id: ID }, request });

	it('shows the form and a delete confirmation', async () => {
		const meal = { id: ID, name: 'Usual', items: [egg] };
		store.get.mockResolvedValue(meal);
		nutrition.mealOptions.mockResolvedValue([{ ...meal, kcal: 140, partial: true }]);
		const out = html(MealPage, { data: await mealLoad(at()) });
		expect(store.get).toHaveBeenCalledWith('alice', ID);
		expect(out).toContain('value="Usual"');
		expect(out).toContain('Delete this meal?');
		expect(out).toContain('140 kcal · partial');
	});

	it('updates and deletes', async () => {
		store.exists.mockResolvedValue(true);
		store.update.mockResolvedValue({ ok: true, value: ID });
		store.remove.mockResolvedValue(true);
		const toList = { status: 303, location: '/meals' };
		expect(await thrown(() => mealActions.save(at()))).toMatchObject(toList);
		expect(store.update).toHaveBeenCalledWith('alice', ID, input);
		expect(await thrown(() => mealActions.delete(at()))).toMatchObject(toList);
		expect(store.remove).toHaveBeenCalledWith('alice', ID);
	});

	it('answers 404 for a missing or foreign meal, whatever was sent', async () => {
		store.get.mockResolvedValue(null);
		store.exists.mockResolvedValue(false);
		store.remove.mockResolvedValue(false);
		expect(await thrown(() => mealLoad(at()))).toMatchObject({ status: 404 });
		expect(await thrown(() => mealActions.save(at()))).toMatchObject({ status: 404 });
		expect(await thrown(() => mealActions.save(at(post(''))))).toMatchObject({ status: 404 });
		expect(await thrown(() => mealActions.delete(at()))).toMatchObject({ status: 404 });
		expect(store.update).not.toHaveBeenCalled();
	});
});
