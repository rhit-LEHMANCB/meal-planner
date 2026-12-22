import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import FoodFields from './FoodFields.svelte';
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

	// The QA bug only showed on a hydrated server-rendered page (Svelte re-ran the shared template
	// effect and rewrote one-way `value=` inputs); a client mount cannot reproduce that, so this is a
	// guard that every field keeps what is typed. The QA spec `11-form-state` covers the real page.
	it('keeps the typed name and serving name when the mode changes', async () => {
		const screen = render(FoodFields, { values: EMPTY_FOOD_FORM });
		await screen.getByLabelText('Name', { exact: true }).fill('qa-x');
		await screen.getByLabelText('Serving name (optional)').fill('1 bar');
		await screen.getByLabelText('Per 100 g').click();
		await screen.getByLabelText('Per serving, like a label').click();
		await expect.element(screen.getByLabelText('Name', { exact: true })).toHaveValue('qa-x');
		await expect.element(screen.getByLabelText('Serving name (optional)')).toHaveValue('1 bar');
	});

	it('moves an older whole-name unit along with the serving size as it is typed', async () => {
		const screen = render(FoodFields, {
			values: {
				...EMPTY_FOOD_FORM,
				servingName: '½ cup',
				servingGrams: '55',
				units: [
					{ name: '½ cup', grams: '55' },
					{ name: 'scoop', grams: '32' }
				]
			}
		});
		await screen.getByLabelText('Serving size (g)').fill('60');
		await expect.poll(() => posted(screen, 'unitGrams')).toEqual(['60', '32', '']);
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
