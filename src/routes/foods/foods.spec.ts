import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';

const store = vi.hoisted(() => ({
	listOwn: vi.fn(),
	getFull: vi.fn(),
	usage: vi.fn(),
	copy: vi.fn(),
	remove: vi.fn(),
	create: vi.fn(),
	update: vi.fn()
}));
vi.mock('$lib/server/foods', () => ({ getFoodStore: () => store }));

import { load as listLoad } from './+page.server';
import ListPage from './+page.svelte';
import { actions as newActions } from './new/+page.server';
import { actions as foodActions, load as foodLoad } from './[id]/+page.server';
import FoodPage from './[id]/+page.svelte';
import { actions as editActions, load as editLoad } from './[id]/edit/+page.server';

const ME = 'alice';
const locals = (userID: string | null = ME) => ({ userID }) as App.Locals;
const ev = <T>(fields: Record<string, unknown>) => fields as unknown as T;
const post = (fields: Record<string, string>) => {
	const body = new FormData();
	for (const [k, v] of Object.entries(fields)) body.set(k, v);
	return new Request('http://x/foods', { method: 'POST', body });
};
const thrown = async (fn: () => Promise<unknown>) => {
	try {
		await fn();
	} catch (e) {
		return e as { status: number; location?: string };
	}
};
const html = (component: unknown, props: Record<string, unknown>) =>
	render(component as never, { props: props as never }).body;

const bar = {
	id: '11111111-1111-4111-8111-111111111111',
	name: 'Protein bar',
	own: true,
	source: 'custom',
	servingGrams: 60,
	servingName: 'bar',
	kcalPer100g: 383.33,
	proteinPer100g: 33.33,
	carbsPer100g: 41.67,
	fatPer100g: 13.33,
	extras: { sodiumMg: 500, fiberG: null },
	units: [{ unit: 'bar', grams: 60 }]
};
const valid = {
	name: 'Bar',
	mode: 'per100',
	kcal: '400',
	proteinG: '30',
	carbsG: '40',
	fatG: '10'
};

beforeEach(() => {
	vi.clearAllMocks();
	store.usage.mockResolvedValue({ recipeRows: 2, plannedEntries: 1, logEntries: 3 });
});

describe('My foods list', () => {
	it('lists the signed-in user’s foods with a search', async () => {
		store.listOwn.mockResolvedValue([]);
		await listLoad(ev({ locals: locals(), url: new URL('http://x/foods?q=gran') }));
		expect(store.listOwn).toHaveBeenCalledWith(ME, 'gran');
	});

	it('redirects signed-out visitors', async () => {
		expect(
			await thrown(() => listLoad(ev({ locals: locals(null), url: new URL('http://x/foods') })))
		).toMatchObject({ status: 303, location: '/signin' });
	});

	it('shows calories per serving, and an invitation when empty', () => {
		const out = html(ListPage, {
			data: {
				q: '',
				foods: [
					{
						id: bar.id,
						name: 'Protein bar',
						kcalPer100g: 383.33,
						servingGrams: 60,
						servingName: 'bar'
					}
				]
			}
		});
		expect(out).toContain('230 kcal per bar (60 g)');
		const unnamed = html(ListPage, {
			data: {
				q: '',
				foods: [{ id: 'x', name: 'Oats', kcalPer100g: 380, servingGrams: 40, servingName: null }]
			}
		});
		expect(unnamed).toContain('152 kcal per 40 g');
		expect(html(ListPage, { data: { q: '', foods: [] } })).toContain(
			'You have no foods of your own yet'
		);
	});
});

describe('food page', () => {
	it('treats another user’s or a missing food as not found', async () => {
		store.getFull.mockResolvedValue(null);
		expect(
			await thrown(() => foodLoad(ev({ locals: locals(), params: { id: bar.id } })))
		).toMatchObject({
			status: 404
		});
		expect(
			await thrown(() => editLoad(ev({ locals: locals(), params: { id: bar.id } })))
		).toMatchObject({
			status: 404
		});
	});

	it('shows an own food’s panel, units, edit and a delete confirmation with usage', async () => {
		store.getFull.mockResolvedValue(bar);
		const data = await foodLoad(ev({ locals: locals(), params: { id: bar.id } }));
		expect(data.usage).toEqual({ recipeRows: 2, plannedEntries: 1, logEntries: 3 });
		const out = html(FoodPage, { data });
		expect(out).toContain('per serving (1 bar, 60 g)');
		expect(out).toMatch(/data-nutrient="Sodium">(<!--[^>]*-->)*300 mg/);
		expect(out).toContain('1 bar = 60 g');
		expect(out).toContain('2 recipe ingredients will no longer');
		expect(out).toContain('1 planned entry will be removed');
		expect(out).toContain('3 log entries keep their numbers');
		expect(out).not.toContain('Copy to my foods');
	});

	it('shows a serving that is part of a unit with its amount', async () => {
		store.getFull.mockResolvedValue({
			...bar,
			servingName: '2/3 cup',
			servingGrams: 55,
			units: [{ unit: 'cup', grams: 82.5 }]
		});
		const data = await foodLoad(ev({ locals: locals(), params: { id: bar.id } }));
		const out = html(FoodPage, { data });
		expect(out).toContain('per serving (2/3 cup, 55 g)');
		expect(out).toContain('1 cup = 82.5 g');
	});

	it('shows a shared food read-only with Copy to my foods, and no edit form', async () => {
		const shared = {
			...bar,
			own: false,
			source: 'usda',
			name: 'Broccoli, raw',
			servingGrams: null
		};
		store.getFull.mockResolvedValue(shared);
		const data = await foodLoad(ev({ locals: locals(), params: { id: bar.id } }));
		expect(data.usage).toBeNull();
		const out = html(FoodPage, { data });
		expect(out).toContain('Copy to my foods');
		expect(out).toContain('per 100 g');
		expect(out).not.toContain('Delete this food?');
		expect(
			await thrown(() => editLoad(ev({ locals: locals(), params: { id: bar.id } })))
		).toMatchObject({
			status: 404
		});
	});

	it('copies into the user’s foods and opens the copy to edit', async () => {
		store.copy.mockResolvedValue('copy-id');
		expect(
			await thrown(() => foodActions.copy(ev({ locals: locals(), params: { id: bar.id } })))
		).toMatchObject({ status: 303, location: '/foods/copy-id/edit' });
		store.copy.mockResolvedValue(null);
		expect(
			await thrown(() => foodActions.copy(ev({ locals: locals(), params: { id: bar.id } })))
		).toMatchObject({ status: 404 });
	});

	it('deletes an own food, and answers not found otherwise', async () => {
		store.remove.mockResolvedValue(true);
		expect(
			await thrown(() => foodActions.delete(ev({ locals: locals(), params: { id: bar.id } })))
		).toMatchObject({ status: 303, location: '/foods' });
		store.remove.mockResolvedValue(false);
		expect(
			await thrown(() => foodActions.delete(ev({ locals: locals(), params: { id: bar.id } })))
		).toMatchObject({ status: 404 });
	});
});

describe('add and edit', () => {
	it('creates a valid food and opens it', async () => {
		store.create.mockResolvedValue('new-id');
		expect(
			await thrown(() => newActions.default(ev({ locals: locals(), request: post(valid) })))
		).toMatchObject({ status: 303, location: '/foods/new-id' });
		expect(store.create).toHaveBeenCalledWith(ME, expect.objectContaining({ name: 'Bar' }));
	});

	it('refills the form with errors and saves nothing', async () => {
		const result = await newActions.default(
			ev({ locals: locals(), request: post({ ...valid, proteinG: '-1' }) })
		);
		expect(result).toMatchObject({
			status: 400,
			data: { errors: { proteinG: expect.any(String) } }
		});
		expect(store.create).not.toHaveBeenCalled();
	});

	it('updates an own food and refuses others as not found', async () => {
		store.update.mockResolvedValue(true);
		expect(
			await thrown(() =>
				editActions.default(ev({ locals: locals(), params: { id: bar.id }, request: post(valid) }))
			)
		).toMatchObject({ status: 303, location: `/foods/${bar.id}` });
		store.update.mockResolvedValue(false);
		expect(
			await thrown(() =>
				editActions.default(ev({ locals: locals(), params: { id: bar.id }, request: post(valid) }))
			)
		).toMatchObject({ status: 404 });
	});
});
