import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { DEFAULT_GOALS } from '$lib/domain/nutrition';
import { buildNutritionView } from '$lib/domain/nutrition-view';
import { weekDays } from '$lib/domain/plan';
import Page from './+page.svelte';

const MON = '2026-11-09';
const days = weekDays(MON);
const egg = { kind: 'food', foodId: 'f', name: 'Egg', amount: 2, unit: 'each', units: ['each'] };

const show = (meals: unknown[]) =>
	render(
		Page as never,
		{
			data: {
				monday: MON,
				days,
				today: MON,
				explicitWeek: true,
				goals: DEFAULT_GOALS,
				view: buildNutritionView({ days, today: MON, planned: [], logs: [], goals: DEFAULT_GOALS }),
				recipes: [],
				meals
			},
			form: null
		} as never
	);

describe('quick log of a saved meal', () => {
	it('shows what the picked meal logs and keeps the week in the address', async () => {
		const screen = show([
			{ id: 'm1', name: 'Usual', items: [egg], kcal: 140, partial: true },
			{ id: 'm2', name: 'Emptied', items: [], kcal: 0, partial: false }
		]);
		await screen.getByRole('radio', { name: 'Meal' }).click();
		await screen.getByLabelText('Saved meal').selectOptions('Usual');
		await expect.element(screen.getByText('Egg · 2 each · 140 kcal · partial')).toBeVisible();
		await expect
			.element(screen.getByRole('option', { name: 'Emptied (no items left)' }))
			.toBeDisabled();
		const form = screen.getByLabelText('Saved meal').element().closest('form');
		expect(form?.getAttribute('action')).toBe(`?week=${MON}&/log`);
	});

	it('links to creating a meal when there are none', async () => {
		const screen = show([]);
		await screen.getByRole('radio', { name: 'Meal' }).click();
		await expect.element(screen.getByRole('link', { name: 'Create a meal' })).toBeVisible();
	});
});
