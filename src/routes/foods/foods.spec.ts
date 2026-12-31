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
const reader = vi.hoisted(() => ({ read: vi.fn() }));
const usage = vi.hoisted(() => ({ labelsLeftToday: vi.fn() }));
vi.mock('$lib/server/foods', () => ({ getFoodStore: () => store }));
vi.mock('$lib/server/ai/label-reader', () => ({ getLabelReader: () => reader }));
vi.mock('$lib/server/import-usage', () => ({
	getImportUsage: () => usage,
	DAILY_LABEL_READS: 20
}));

import { load as listLoad } from './+page.server';
import ListPage from './+page.svelte';
import { actions as newActions, load as newLoad } from './new/+page.server';
import NewPage from './new/+page.svelte';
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
	store.usage.mockResolvedValue({ recipeRows: 2, plannedEntries: 1, savedMeals: 1, logEntries: 3 });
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
				foods: [
					{ id: 'x', name: 'Oats', kcalPer100g: 380, servingGrams: 40, servingName: null },
					{
						id: 'y',
						name: 'Granola',
						kcalPer100g: 418.18,
						servingGrams: 55,
						servingName: '2/3 cup'
					}
				]
			}
		});
		expect(unnamed).toContain('152 kcal per 40 g');
		expect(unnamed).toContain('230 kcal per 2/3 cup (55 g)');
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
		expect(data.usage).toEqual({ recipeRows: 2, plannedEntries: 1, savedMeals: 1, logEntries: 3 });
		const out = html(FoodPage, { data });
		expect(out).toContain('per serving (1 bar, 60 g)');
		expect(out).toMatch(/data-nutrient="Sodium">(<!--[^>]*-->)*300 mg/);
		expect(out).toContain('1 bar = 60 g');
		expect(out).toContain('2 recipe ingredients will no longer');
		expect(out).toContain('1 planned entry will be removed');
		expect(out).toContain('3 log entries keep their numbers');
		expect(out).toContain('It will be removed from 1 saved meal.');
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
			await thrown(() => newActions.save(ev({ locals: locals(), request: post(valid) })))
		).toMatchObject({ status: 303, location: '/foods/new-id' });
		expect(store.create).toHaveBeenCalledWith(ME, expect.objectContaining({ name: 'Bar' }));
	});

	it('refills the form with errors and saves nothing', async () => {
		const result = await newActions.save(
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

describe('fill from a label photo', () => {
	const photo = new File(['x'], 'label.jpg', { type: 'image/jpeg' });
	const readRequest = (fields: Record<string, string> = {}) => {
		const body = new FormData();
		for (const [k, v] of Object.entries(fields)) body.set(k, v);
		body.set('photo', photo);
		return new Request('http://x/foods/new', { method: 'POST', body });
	};
	const filled = {
		name: '',
		mode: 'serving' as const,
		servingGrams: '355',
		servingName: '1 bottle',
		values: { kcal: '150', fatG: '0', carbsG: '39', proteinG: '0' },
		units: []
	};

	beforeEach(() => usage.labelsLeftToday.mockResolvedValue(17));

	it('shows the reads left', async () => {
		const data = await newLoad(ev({ locals: locals() }));
		expect(usage.labelsLeftToday).toHaveBeenCalledWith(ME);
		const out = html(NewPage, { data, form: null });
		expect(out).toContain('Fill from a label photo');
		expect(out).toContain('17 of 20 label reads left today.');
	});

	it('sends signed-out visitors to sign-in without reading', async () => {
		expect(
			await thrown(() => newActions.read(ev({ locals: locals(null), request: readRequest() })))
		).toMatchObject({ status: 303, location: '/signin' });
		expect(reader.read).not.toHaveBeenCalled();
	});

	it('fills the form with its notices and saves nothing', async () => {
		const notices = [{ kind: 'volume', text: 'Estimated from mL.' }];
		reader.read.mockResolvedValue({ ok: true, values: filled, notices });
		const result = await newActions.read(
			ev({ locals: locals(), request: readRequest({ name: 'Cola' }) })
		);
		expect(reader.read).toHaveBeenCalledWith(
			ME,
			expect.any(File),
			expect.objectContaining({ name: 'Cola' })
		);
		expect(result).toEqual({ values: filled, notices, labelName: '' });
		expect(store.create).not.toHaveBeenCalled();
		const data = await newLoad(ev({ locals: locals() }));
		const out = html(NewPage, { data, form: result });
		expect(out).toContain('Filled from the label.');
		expect(out).toContain('Estimated from mL.');
		expect(out).toContain('value="355"');
	});

	it('replaces a name the previous label filled, but not one the user changed', async () => {
		reader.read.mockResolvedValue({
			ok: true,
			values: { ...filled, name: 'Brand B' },
			notices: []
		});
		const read = (name: string) =>
			newActions.read(
				ev({ locals: locals(), request: readRequest({ name, labelName: 'Brand A' }) })
			);
		expect(await read('Brand A')).toMatchObject({ labelName: 'Brand B' });
		expect(reader.read.mock.lastCall![2].name).toBe('');
		expect(await read('My bar')).toMatchObject({ labelName: '' });
		expect(reader.read.mock.lastCall![2].name).toBe('My bar');
		// A failed read keeps whatever is in the form.
		reader.read.mockResolvedValue({ ok: false, reason: 'no-label' });
		expect(await read('Brand A')).toMatchObject({ data: { values: { name: 'Brand A' } } });
	});

	it.each([
		['photo-missing', 400, 'Choose a photo'],
		['photo-type', 415, 'JPEG, PNG or WebP'],
		['photo-too-large', 413, '5 MB'],
		['photo-unreadable', 422, 'could not be read'],
		['cooldown', 429, 'wait a few seconds'],
		['daily-limit', 429, 'midnight UTC'],
		['no-label', 422, 'No Nutrition Facts label'],
		['not-us', 422, 'Only US'],
		['unreadable', 422, 'could not be read'],
		['unavailable', 503, 'unavailable right now']
	])('explains %s and keeps the typed values', async (reason, status, message) => {
		reader.read.mockResolvedValue({ ok: false, reason });
		const result = (await newActions.read(
			ev({ locals: locals(), request: readRequest({ name: 'Oats', kcal: '380' }) })
		)) as { status: number; data: Record<string, unknown> };
		expect(result).toMatchObject({
			status,
			data: {
				labelFailure: expect.stringContaining(message),
				labelsLeft: 17,
				values: { name: 'Oats', values: { kcal: '380' } }
			}
		});
		const data = await newLoad(ev({ locals: locals() }));
		const out = html(NewPage, { data, form: result.data });
		expect(out).toContain('value="Oats"');
		expect(out).toContain('data-label-failure');
	});
});
