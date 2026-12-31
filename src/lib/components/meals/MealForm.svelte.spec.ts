import { afterEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import MealForm from './MealForm.svelte';
import type { Meal } from '$lib/domain/meals';
// Widths depend on the app's Tailwind CSS.
import '../../../routes/layout.css';

// Outside a running app SvelteKit cannot decode an action's reply, so this stands in for `enhance`.
const action = vi.hoisted(() => ({
	result: { type: 'success' } as unknown,
	sent: [] as [string, FormDataEntryValue][][],
	update: vi.fn(async () => {})
}));
vi.mock('$app/forms', () => ({
	enhance: (form: HTMLFormElement, submit: () => (o: unknown) => Promise<void>) => {
		form.addEventListener('submit', async (event) => {
			event.preventDefault();
			action.sent.push([...new FormData(form).entries()]);
			await submit()({ result: action.result, update: action.update });
		});
	}
}));

const recipes = [{ id: 'r1', title: 'Granola' }];
const meal: Meal = {
	id: 'm1',
	name: 'Usual',
	items: [
		{ kind: 'food', foodId: 'f1', name: 'Egg', amount: 2, unit: 'each', units: ['g', 'each'] },
		{ kind: 'food', foodId: 'f2', name: 'Bar', amount: 1, unit: 'bar', units: ['g'] },
		{ kind: 'recipe', recipeId: 'r1', name: 'Granola', servings: 1 }
	]
};

const order = (root: Element) =>
	[...root.querySelectorAll<HTMLInputElement>('input[name="itemRef"]')].map((i) => i.value);

afterEach(() => {
	vi.unstubAllGlobals();
});

describe('MealForm', () => {
	it('fills in a meal to edit and marks a unit its food no longer has', async () => {
		const screen = render(MealForm, { meal, recipes });
		await expect.element(screen.getByPlaceholder('Usual breakfast')).toHaveValue('Usual');
		await expect.element(screen.getByLabelText('Amount of Egg')).toHaveValue('2');
		await expect.element(screen.getByLabelText('Unit of Egg')).toHaveValue('each');
		await expect.element(screen.getByLabelText('Unit of Bar')).toHaveValue('bar');
		await expect.element(screen.getByRole('option', { name: 'bar (gone)' })).toBeInTheDocument();
		await expect.element(screen.getByLabelText('Servings of Granola')).toHaveValue('1');
	});

	it('finds and adds a food, and a recipe', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async () =>
				Response.json({ foods: [{ id: 'f9', name: 'Oats', own: true, units: ['cup', 'g'] }] })
			)
		);
		const screen = render(MealForm, { recipes });
		await expect.element(screen.getByText('Nothing here yet.', { exact: false })).toBeVisible();
		await screen.getByLabelText('Food', { exact: true }).fill('oats');
		await userEvent.keyboard('{Enter}');
		await screen.getByRole('button', { name: /Oats/ }).click();
		await expect.element(screen.getByLabelText('Amount of Oats')).toHaveFocus();
		await expect.element(screen.getByLabelText('Unit of Oats')).toHaveValue('g');

		await screen.getByLabelText('Recipe', { exact: true }).selectOptions('Granola');
		await screen.getByRole('button', { name: 'Add recipe' }).click();
		await expect.element(screen.getByLabelText('Servings of Granola')).toHaveValue('1');
		expect(order(screen.container)).toEqual(['f9', 'r1']);
	});

	it('wraps a found food with one very long word', async () => {
		const long = `Avery${'very'.repeat(20)}longname`;
		vi.stubGlobal(
			'fetch',
			vi.fn(async () =>
				Response.json({ foods: [{ id: 'f9', name: long, own: true, units: ['g'] }] })
			)
		);
		const screen = render(MealForm, { recipes });
		await screen.getByLabelText('Food', { exact: true }).fill('avery');
		await screen.getByRole('button', { name: 'Search' }).click();
		const found = screen.getByRole('list', { name: 'Foods found' });
		await expect.element(found).toBeVisible();
		expect(found.element().scrollWidth).toBeLessThanOrEqual(found.element().clientWidth);
	});

	it('says when nothing matches and when the search fails', async () => {
		const fetch = vi.fn(async () => Response.json({ foods: [] }));
		vi.stubGlobal('fetch', fetch);
		const screen = render(MealForm, { recipes });
		await screen.getByLabelText('Food', { exact: true }).fill('zzz');
		await screen.getByRole('button', { name: 'Search' }).click();
		await expect.element(screen.getByText('No foods match.')).toBeVisible();
		fetch.mockRejectedValueOnce(new TypeError('offline'));
		await screen.getByRole('button', { name: 'Search' }).click();
		await expect.element(screen.getByText('The search did not work. Try again.')).toBeVisible();
	});

	it('reorders and removes rows with the keyboard, keeping focus on a control', async () => {
		const screen = render(MealForm, { meal, recipes });
		(screen.getByRole('button', { name: 'Move Bar up' }).element() as HTMLButtonElement).focus();
		await userEvent.keyboard('{Enter}');
		await expect.poll(() => order(screen.container)).toEqual(['f2', 'f1', 'r1']);
		// Bar is first now, so its Up button is disabled and Down takes the focus.
		await expect.element(screen.getByRole('button', { name: 'Move Bar up' })).toBeDisabled();
		await expect.element(screen.getByRole('button', { name: 'Move Bar down' })).toHaveFocus();
		await screen.getByRole('button', { name: 'Remove Egg' }).click();
		await expect.poll(() => order(screen.container)).toEqual(['f2', 'r1']);
		await expect.element(screen.getByRole('button', { name: 'Remove Granola' })).toHaveFocus();
	});

	it('keeps what was typed and shows errors at their rows', async () => {
		action.result = {
			type: 'failure',
			data: {
				errors: { name: 'Enter a name.' },
				itemErrors: { 0: { amount: 'Enter an amount greater than 0.' } }
			}
		};
		const screen = render(MealForm, { meal, recipes });
		await screen.getByPlaceholder('Usual breakfast').fill('');
		await screen.getByLabelText('Amount of Egg').fill('0');
		await screen.getByRole('button', { name: 'Save meal' }).click();
		await expect.element(screen.getByText('Enter a name.')).toBeVisible();
		await expect.element(screen.getByText('Enter an amount greater than 0.')).toBeVisible();
		await expect.element(screen.getByPlaceholder('Usual breakfast')).toHaveFocus();
		await expect.element(screen.getByLabelText('Amount of Egg')).toHaveValue('0');
		expect(order(screen.container)).toEqual(['f1', 'f2', 'r1']);
	});

	it('stops offering items at 30', async () => {
		const items = Array.from({ length: 30 }, () => meal.items[0]);
		const screen = render(MealForm, { meal: { ...meal, items }, recipes });
		await expect.element(screen.getByText('A meal can have at most 30 items.')).toBeVisible();
		await expect.element(screen.getByRole('button', { name: 'Search' })).not.toBeInTheDocument();
	});
});
