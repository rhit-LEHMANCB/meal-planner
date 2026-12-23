import { beforeEach, describe, expect, it, vi } from 'vitest';

const store = vi.hoisted(() => ({
	list: vi.fn(),
	get: vi.fn(),
	create: vi.fn(),
	update: vi.fn(),
	remove: vi.fn(),
	foodErrors: vi.fn()
}));

vi.mock('$env/dynamic/private', () => ({ env: {} }));
vi.mock('$lib/server/recipes', () => ({ getRecipeStore: () => store }));
const foodStore = vi.hoisted(() => ({ getMany: vi.fn(), nutritionFor: vi.fn() }));
vi.mock('$lib/server/foods', () => ({ getFoodStore: () => foodStore }));

import { load as listLoad } from './+page.server';
import { actions as newActions } from './new/+page.server';
import { actions as showActions, load as showLoad } from './[id]/+page.server';
import { actions as editActions, load as editLoad } from './[id]/edit/+page.server';

const ME = 'user-me';
const THEIRS_ID = '11111111-1111-4111-8111-111111111111';

const locals = (userID: string | null = ME) => ({ userID, email: 'me@example.com' });
type Row = { raw?: string; amount?: string; unit?: string; name?: string; note?: string };
const formRequest = (fields: Record<string, string>, rows: Row[] = [beans]) => {
	const body = new FormData();
	for (const [k, v] of Object.entries(fields)) body.set(k, v);
	for (const row of rows) {
		body.append('ingredientRaw', row.raw ?? '');
		body.append('ingredientAmount', row.amount ?? '');
		body.append('ingredientUnit', row.unit ?? '');
		body.append('ingredientName', row.name ?? '');
		body.append('ingredientNote', row.note ?? '');
	}
	return new Request('http://localhost/recipes', { method: 'POST', body });
};
const beans: Row = {
	raw: '1 can beans, drained',
	amount: '1',
	unit: 'can',
	name: 'beans',
	note: 'drained'
};
const valid = { title: 'Chili', servings: '4', steps: 'Cook.' };

// The routes only use these event fields; the cast keeps the tests free of SvelteKit's full event type.
const event = <T>(fields: Record<string, unknown>) => fields as unknown as T;

beforeEach(() => {
	vi.resetAllMocks();
	store.foodErrors.mockResolvedValue({});
	foodStore.getMany.mockResolvedValue([]);
	foodStore.nutritionFor.mockResolvedValue(new Map());
});

describe('recipe list', () => {
	it('lists only the signed-in user and searches with their id', async () => {
		store.list.mockResolvedValue([{ id: 'a' }]);

		const data = await listLoad(
			event({ locals: locals(), url: new URL('http://localhost/recipes?q=chili') })
		);

		expect(store.list).toHaveBeenCalledWith(ME);
		expect(store.list).toHaveBeenCalledWith(ME, 'chili');
		expect(data).toMatchObject({ q: 'chili', total: 1 });
	});

	it('sends a signed-out request to sign-in instead of querying', async () => {
		await expect(
			listLoad(event({ locals: locals(null), url: new URL('http://localhost/recipes') }))
		).rejects.toMatchObject({ status: 303, location: '/signin' });
		expect(store.list).not.toHaveBeenCalled();
	});
});

describe("someone else's recipe behaves like a missing one", () => {
	beforeEach(() => {
		// The store answers "not found" for another owner's id, which is its contract.
		store.get.mockResolvedValue(null);
		store.update.mockResolvedValue(false);
		store.remove.mockResolvedValue(false);
	});

	it('load returns 404 and asks the store with the viewer, not the owner', async () => {
		await expect(
			showLoad(event({ locals: locals(), params: { id: THEIRS_ID } }))
		).rejects.toMatchObject({ status: 404 });
		expect(store.get).toHaveBeenCalledWith(ME, THEIRS_ID);
	});

	it('the edit page load returns 404', async () => {
		await expect(
			editLoad(event({ locals: locals(), params: { id: THEIRS_ID } }))
		).rejects.toMatchObject({ status: 404 });
	});

	it('the edit action returns 404 and saves nothing', async () => {
		await expect(
			editActions.default(
				event({
					request: formRequest(valid),
					locals: locals(),
					params: { id: THEIRS_ID }
				})
			)
		).rejects.toMatchObject({ status: 404 });
		expect(store.update).toHaveBeenCalledWith(
			ME,
			THEIRS_ID,
			expect.objectContaining({ title: 'Chili' })
		);
	});

	it('the delete action returns 404', async () => {
		await expect(
			showActions.delete(event({ locals: locals(), params: { id: THEIRS_ID } }))
		).rejects.toMatchObject({ status: 404 });
		expect(store.remove).toHaveBeenCalledWith(ME, THEIRS_ID);
	});
});

describe('create', () => {
	it('re-shows the form with errors and what was typed, saving nothing', async () => {
		const result = await newActions.default(
			event({ request: formRequest({ ...valid, title: '', servings: '0' }), locals: locals() })
		);

		expect(result).toMatchObject({
			status: 400,
			data: {
				errors: { title: expect.any(String), servings: expect.any(String) },
				values: {
					ingredients: [
						{
							raw: '1 can beans, drained',
							amount: '1',
							unit: 'can',
							name: 'beans',
							note: 'drained'
						}
					]
				}
			}
		});
		expect(store.create).not.toHaveBeenCalled();
	});

	it('saves for the signed-in user and redirects to the new recipe', async () => {
		store.create.mockResolvedValue('new-id');

		await expect(
			newActions.default(event({ request: formRequest(valid), locals: locals() }))
		).rejects.toMatchObject({ status: 303, location: '/recipes/new-id' });
		expect(store.create).toHaveBeenCalledWith(
			ME,
			expect.objectContaining({
				title: 'Chili',
				servings: 4,
				ingredients: [
					{
						rawText: '1 can beans, drained',
						quantity: 1,
						unit: 'can',
						name: 'beans',
						note: 'drained',
						status: 'parsed',
						foodId: null,
						grams: null,
						gramsSource: null
					}
				]
			})
		);
	});

	it('shows an error next to a bad row and keeps every row', async () => {
		const rows = [beans, { amount: 'lots', name: 'rice' }];
		const result = await newActions.default(
			event({ request: formRequest(valid, rows), locals: locals() })
		);
		expect(result).toMatchObject({
			status: 400,
			data: {
				errors: { rows: { 1: { amount: expect.any(String) } } },
				values: { ingredients: [{ name: 'beans' }, { name: 'rice', amount: 'lots' }] }
			}
		});
		expect(store.create).not.toHaveBeenCalled();
	});
});

describe('edit and delete by the owner', () => {
	it('counts a weight written in an ingredient note on the recipe page', async () => {
		store.get.mockResolvedValue({
			id: 'mine',
			servings: 1,
			ingredients: [
				{ name: 'beans', quantity: 1, unit: 'can', note: '400 g', foodId: 'f', grams: null }
			]
		});
		const food = { id: 'f', kcalPer100g: 100, proteinPer100g: 0, carbsPer100g: 0, fatPer100g: 0 };
		foodStore.nutritionFor.mockResolvedValue(new Map([['f', { ...food, units: {} }]]));
		const data = (await showLoad(event({ locals: locals(), params: { id: 'mine' } }))) as {
			nutrition: { perServing: { kcal: number }; rows: boolean[] };
		};
		expect(data.nutrition.perServing.kcal).toBe(400);
		expect(data.nutrition.rows).toEqual([true]);
	});

	it('saves changes and returns to the recipe', async () => {
		store.update.mockResolvedValue(true);

		await expect(
			editActions.default(
				event({ request: formRequest(valid), locals: locals(), params: { id: 'r1' } })
			)
		).rejects.toMatchObject({ status: 303, location: '/recipes/r1' });
		expect(store.update).toHaveBeenCalledWith(
			ME,
			'r1',
			expect.objectContaining({
				ingredients: [
					expect.objectContaining({
						rawText: '1 can beans, drained',
						quantity: 1,
						unit: 'can',
						note: 'drained'
					})
				]
			})
		);
	});

	it('loads the edit form with stored rows as they are, and plain-text rows pre-filled', async () => {
		store.get.mockResolvedValue({
			id: 'r1',
			title: 'Chili',
			servings: 4,
			totalMinutes: null,
			sourceUrl: null,
			instructions: [],
			ingredients: [
				{
					rawText: '2 tbsp chili powder, divided',
					quantity: 2,
					unit: 'tbsp',
					name: 'chili powder',
					note: 'divided',
					status: 'parsed'
				},
				{
					rawText: '1 cup rice',
					quantity: null,
					unit: null,
					name: null,
					note: null,
					status: 'unparsed'
				}
			]
		});
		const data = await editLoad(event({ locals: locals(), params: { id: 'r1' } }));
		expect(data.values.ingredients).toMatchObject([
			{
				raw: '2 tbsp chili powder, divided',
				amount: '2',
				unit: 'tbsp',
				name: 'chili powder',
				note: 'divided'
			},
			{ raw: '1 cup rice', amount: '1', unit: 'cup', name: 'rice', note: '' }
		]);
		expect(store.update).not.toHaveBeenCalled();
	});

	it('keeps the form and shows errors when an edit is invalid', async () => {
		const result = await editActions.default(
			event({
				request: formRequest({ ...valid, title: '' }),
				locals: locals(),
				params: { id: 'r1' }
			})
		);
		expect(result).toMatchObject({ status: 400, data: { errors: { title: expect.any(String) } } });
		expect(store.update).not.toHaveBeenCalled();
	});

	it('deletes and goes back to the list', async () => {
		store.remove.mockResolvedValue(true);

		await expect(
			showActions.delete(event({ locals: locals(), params: { id: 'r1' } }))
		).rejects.toMatchObject({ status: 303, location: '/recipes' });
	});

	it('shows a recipe with its ingredients in the stored order and its nutrition', async () => {
		const FOOD = '22222222-2222-4222-8222-222222222222';
		const ingredients = [
			{
				rawText: '200 g rice',
				quantity: 200,
				unit: 'g',
				name: 'rice',
				note: null,
				status: 'parsed',
				foodId: FOOD,
				foodName: 'Rice',
				grams: null
			},
			{
				rawText: 'salt',
				quantity: null,
				unit: null,
				name: 'salt',
				note: null,
				status: 'skipped',
				foodId: null,
				foodName: null,
				grams: null
			}
		];
		store.get.mockResolvedValue({ id: 'r1', title: 'Chili', servings: 2, ingredients });
		foodStore.nutritionFor.mockResolvedValue(
			new Map([
				[
					FOOD,
					{
						id: FOOD,
						kcalPer100g: 130,
						proteinPer100g: 3,
						carbsPer100g: 28,
						fatPer100g: 0,
						units: {}
					}
				]
			])
		);
		const data = await showLoad(event({ locals: locals(), params: { id: 'r1' } }));
		expect(data.recipe.ingredients).toEqual(ingredients);
		expect(foodStore.nutritionFor).toHaveBeenCalledWith(ME, [FOOD]);
		expect(data.nutrition).toMatchObject({
			counted: 1,
			total: 2,
			partial: true,
			rows: [true, false]
		});
		expect(data.nutrition.perServing.kcal).toBe(130);
	});
});

describe('food links', () => {
	it('refuses a save naming a food the user cannot see, and saves nothing', async () => {
		store.foodErrors.mockResolvedValue({
			0: { food: 'That food was not found. Pick another one.' }
		});
		const result = await newActions.default(
			event({ request: formRequest(valid), locals: locals() })
		);
		expect(result).toMatchObject({
			status: 400,
			data: { errors: { rows: { 0: { food: 'That food was not found. Pick another one.' } } } }
		});
		expect(store.create).not.toHaveBeenCalled();
	});
});
