import { describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { weekDays } from '$lib/domain/plan';
import Page from './+page.svelte';
// The breakpoint classes decide whether the grid or the phone list shows.
import '../layout.css';

// Outside a running app SvelteKit cannot decode an action's reply, so this stands in for `enhance`.
vi.mock('$app/forms', () => ({
	enhance: (form: HTMLFormElement, submit: () => (o: unknown) => Promise<void>) => {
		form.addEventListener('submit', async (event) => {
			event.preventDefault();
			await submit()({ result: { type: 'success' }, update: async () => {} });
		});
	}
}));

const MON = '2026-11-09';
const egg = {
	id: 'e1',
	date: MON,
	slot: 'breakfast',
	kind: 'food',
	title: 'Egg',
	recipeId: null,
	servings: 1,
	cooked: null,
	drawn: 0,
	batchId: null,
	eatBy: null,
	pastEatBy: false,
	gone: false,
	foodId: 'f1',
	amount: 2,
	unit: 'each',
	units: ['g', 'each']
};

describe('plan page', () => {
	it('confirms a slot saved as a meal, with a link to My meals', async () => {
		await page.viewport(390, 844);
		const screen = render(
			Page as never,
			{
				data: {
					monday: MON,
					days: weekDays(MON),
					today: MON,
					explicitWeek: true,
					dayKcal: {},
					entries: [egg],
					recipes: [],
					batches: [],
					meals: []
				}
			} as never
		);
		await screen.getByRole('button', { name: 'Save Mon breakfast as a meal' }).click();
		await screen.getByLabelText('Name').fill('Usual');
		await screen.getByRole('button', { name: 'Save meal' }).click();
		await expect.element(screen.getByText('Saved “Usual” to')).toBeVisible();
		await expect
			.element(screen.getByRole('link', { name: 'My meals' }))
			.toHaveAttribute('href', '/meals');
		await expect.element(screen.getByRole('dialog')).not.toBeInTheDocument();
	});
});
