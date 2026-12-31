import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import FoodPage from './+page.svelte';

const food = {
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
	extras: {},
	units: [{ unit: 'bar', grams: 60 }]
};

describe('food page delete confirmation', () => {
	it('cancelling closes the confirmation without submitting the delete', async () => {
		const props = {
			data: { food, usage: { recipeRows: 1, plannedEntries: 0, savedMeals: 0, logEntries: 0 } }
		};
		const screen = render(FoodPage, props as never);
		const submitted = vi.fn((e: Event) => e.preventDefault());
		document.addEventListener('submit', submitted, true);
		await screen.getByRole('button', { name: 'Delete' }).click();
		const dialog = document.querySelector('dialog')!;
		expect(dialog.open).toBe(true);
		await expect
			.element(screen.getByText('1 recipe ingredient will no longer', { exact: false }))
			.toBeVisible();
		await screen.getByRole('button', { name: 'Cancel' }).click();
		expect(dialog.open).toBe(false);
		expect(submitted).not.toHaveBeenCalled();
		document.removeEventListener('submit', submitted, true);
	});
});
