import { beforeEach, describe, expect, it, vi } from 'vitest';

const store = vi.hoisted(() => ({ create: vi.fn(), get: vi.fn() }));
vi.mock('$lib/server/foods', () => ({
	getFoodStore: () => store,
	withNutrition: async (_s: unknown, _u: string, options: { id: string }[]) =>
		options.map((o) => ({ ...o, nutrition: null }))
}));

import { POST } from './+server';

const post = (fields: Record<string, string>, locals = { userID: 'alice' } as App.Locals) => {
	const body = new FormData();
	for (const [k, v] of Object.entries(fields)) body.set(k, v);
	return POST({
		locals,
		request: new Request('http://x/foods/quick', { method: 'POST', body })
	} as never);
};

const valid = {
	name: 'Bar',
	mode: 'per100',
	kcal: '400',
	proteinG: '30',
	carbsG: '40',
	fatG: '10'
};

beforeEach(() => vi.clearAllMocks());

describe('POST /foods/quick', () => {
	it('redirects signed-out visitors', async () => {
		await expect(post(valid, {} as App.Locals)).rejects.toMatchObject({ status: 303 });
		expect(store.create).not.toHaveBeenCalled();
	});

	it('returns field errors and saves nothing for an invalid food', async () => {
		const res = await post({ ...valid, proteinG: '-1' });
		expect(res.status).toBe(400);
		expect(await res.json()).toEqual({ errors: { proteinG: expect.any(String) } });
		expect(store.create).not.toHaveBeenCalled();
	});

	it('creates the food for the signed-in user and returns it', async () => {
		store.create.mockResolvedValue('f1');
		store.get.mockResolvedValue({ id: 'f1', name: 'Bar', own: true, units: ['g'] });
		const res = await post(valid);
		expect(store.create).toHaveBeenCalledWith(
			'alice',
			expect.objectContaining({ name: 'Bar', kcalPer100g: 400 })
		);
		expect(await res.json()).toEqual({
			food: { id: 'f1', name: 'Bar', own: true, units: ['g'], nutrition: null }
		});
	});
});
