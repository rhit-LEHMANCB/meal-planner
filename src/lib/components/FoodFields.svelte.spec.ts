import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import FoodFields from './FoodFields.svelte';
import NewFoodDialog from './NewFoodDialog.svelte';
import NutritionFactsPanel from './NutritionFactsPanel.svelte';
import { EMPTY_FOOD_FORM } from '$lib/domain/food-form';

const posted = (screen: ReturnType<typeof render>, name: string) =>
	[...screen.container.querySelectorAll<HTMLInputElement>(`input[name="${name}"]`)].map(
		(input) => input.value
	);

describe('FoodFields', () => {
	it('shows the per-100 g line while entering per serving', async () => {
		const screen = render(FoodFields, { values: EMPTY_FOOD_FORM });
		await screen.getByLabelText('Serving size (g)').fill('60');
		await screen.getByLabelText('Calories (kcal)').fill('230');
		await screen.getByLabelText('Protein (g)').fill('20');
		await expect.element(screen.getByText(/Per 100 g: 383.3 kcal, 33.3 g protein/)).toBeVisible();
		await screen.getByLabelText('Per 100 g').click();
		expect(screen.container.querySelector('[data-per100]')).toBeNull();
	});

	it('adds and removes units, posting them as parallel fields', async () => {
		const screen = render(FoodFields, {
			values: { ...EMPTY_FOOD_FORM, units: [{ name: 'scoop', grams: '32' }] }
		});
		expect(posted(screen, 'unitName')).toEqual(['scoop', '']);
		await screen.getByRole('button', { name: 'Add unit' }).click();
		expect(posted(screen, 'unitName')).toHaveLength(3);
		await screen.getByRole('button', { name: 'Remove unit scoop' }).click();
		expect(posted(screen, 'unitName')).toEqual(['', '']);
	});

	it('opens the extra nutrients when one has a value or an error, and shows errors', async () => {
		const screen = render(FoodFields, {
			values: { ...EMPTY_FOOD_FORM, values: { sodiumMg: '300' } },
			errors: { satFatG: 'Saturated fat cannot be more than total fat.' }
		});
		expect(screen.container.querySelector('details')?.open).toBe(true);
		await expect
			.element(screen.getByText('Saturated fat cannot be more than total fat.'))
			.toBeVisible();
		await expect.element(screen.getByLabelText('Sodium (mg)')).toHaveValue('300');
	});
});

describe('NutritionFactsPanel', () => {
	const macros = {
		kcal: 230,
		proteinG: 20,
		carbsG: 25,
		fatG: 8,
		extras: {
			sodiumMg: { value: 300, partial: false },
			fiberG: { value: 3.25, partial: true }
		}
	};

	it('shows label values, partial markers and unknowns as not given', async () => {
		const screen = render(NutritionFactsPanel, { macros, basis: 'per serving (60 g)' });
		const value = (label: string) =>
			screen.container.querySelector(`[data-nutrient="${label}"]`)?.textContent?.trim();
		expect(value('Calories')).toBe('230');
		expect(value('Sodium')).toBe('300 mg');
		expect(value('Dietary fiber')).toMatch(/^3\.3 g\s\*$/);
		expect(value('Potassium')).toBe('not given');
		await expect.element(screen.getByText('per serving (60 g)')).toBeVisible();
	});

	it('hides nutrients nothing knows when asked', () => {
		const screen = render(NutritionFactsPanel, { macros, basis: 'x', hideUnknown: true });
		expect(screen.container.textContent).not.toContain('Potassium');
		expect(screen.container.textContent).not.toContain('not given');
		expect(screen.container.textContent).toContain('Sodium');
	});
});

describe('NewFoodDialog', () => {
	afterEach(() => vi.unstubAllGlobals());

	it('creates a food through /foods/quick and hands it back', async () => {
		const created = { id: 'f1', name: 'Bar', own: true, units: ['g', 'bar'], nutrition: null };
		const fetch = vi.fn(async () => new Response(JSON.stringify({ food: created })));
		vi.stubGlobal('fetch', fetch);
		const oncreated = vi.fn();
		const screen = render(NewFoodDialog, { oncreated, initialName: 'Bar' });
		await screen.getByRole('button', { name: 'New food' }).click();
		await expect.element(screen.getByLabelText('Name', { exact: true })).toHaveValue('Bar');
		await screen.getByLabelText('Calories (kcal)').fill('230');
		await screen.getByRole('button', { name: 'Save food' }).click();
		await vi.waitFor(() => expect(oncreated).toHaveBeenCalledWith(created));
		const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
		expect(url).toContain('/foods/quick');
		expect((init.body as FormData).get('name')).toBe('Bar');
	});

	it('shows field errors from the server and keeps the dialog open', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(
				async () =>
					new Response(JSON.stringify({ errors: { proteinG: 'Required.' } }), { status: 400 })
			)
		);
		const oncreated = vi.fn();
		const screen = render(NewFoodDialog, { oncreated });
		await screen.getByRole('button', { name: 'New food' }).click();
		await screen.getByRole('button', { name: 'Save food' }).click();
		await expect.element(screen.getByText('Fix the highlighted fields.')).toBeVisible();
		expect(oncreated).not.toHaveBeenCalled();
	});
});
