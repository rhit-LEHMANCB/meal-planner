import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import AddDialog from './AddDialog.svelte';
import type { Batch, PlanEntry } from '$lib/domain/plan';
// Tab widths depend on the app's Tailwind CSS.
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

const recipes = [
	{ id: 'r-chili', title: 'Turkey chili', servings: 6 },
	{ id: 'r-chicken', title: 'Roast chicken', servings: 4 }
];

const batch = (over: Partial<Batch>): Batch => ({
	id: 'b1',
	recipeId: 'r-chili',
	title: 'Turkey chili',
	cookedOn: '2026-10-19',
	cookSlot: 'dinner',
	eatBy: '2026-10-23',
	cooked: 6,
	eaten: 2,
	spare: 4,
	free: 3,
	thrownOutAt: null,
	draws: [],
	state: 'fridge',
	leftOn: null,
	...over
});

const batches = [
	batch({}),
	batch({ id: 'b-later', title: 'Sheet-pan salmon', cookedOn: '2026-10-21' }),
	batch({ id: 'b-empty', title: 'Lemon pasta', free: 0 })
];

const props = (over: Record<string, unknown> = {}) => ({
	target: { date: '2026-10-20', slot: 'dinner' as const },
	editing: null,
	recipes,
	batches,
	onclose: () => {},
	...over
});

afterEach(async () => {
	vi.unstubAllGlobals();
	action.result = { type: 'success' };
	await page.viewport(414, 896);
});

describe('AddDialog', () => {
	it('opens for the slot with Recipe, Leftover, Food and Meal tabs', async () => {
		const screen = render(AddDialog, { props: props() });
		await expect.element(screen.getByRole('heading', { name: 'Add to Tue dinner' })).toBeVisible();
		await expect
			.element(screen.getByRole('tab', { name: 'Recipe' }))
			.toHaveAttribute('aria-selected', 'true');
		await expect.element(screen.getByRole('tab', { name: 'Leftover' })).toBeVisible();
		await expect.element(screen.getByRole('tab', { name: 'Food' })).toBeVisible();
		await expect.element(screen.getByRole('tab', { name: 'Meal' })).toBeVisible();
	});

	it('moves between tabs with the arrow keys', async () => {
		const screen = render(AddDialog, { props: props() });
		await screen.getByRole('tab', { name: 'Recipe' }).click();
		await userEvent.keyboard('{ArrowRight}');
		await expect
			.element(screen.getByRole('tab', { name: 'Leftover' }))
			.toHaveAttribute('aria-selected', 'true');
		await userEvent.keyboard('{ArrowLeft}{ArrowLeft}');
		await expect
			.element(screen.getByRole('tab', { name: 'Meal' }))
			.toHaveAttribute('aria-selected', 'true');
		await userEvent.keyboard('{ArrowLeft}');
		await expect
			.element(screen.getByRole('tab', { name: 'Food' }))
			.toHaveAttribute('aria-selected', 'true');
	});

	describe('Meal tab', () => {
		const egg = {
			kind: 'food' as const,
			foodId: 'f1',
			name: 'Egg',
			amount: 2,
			unit: 'each',
			units: ['g', 'each']
		};
		const meals = [
			{ id: 'm1', name: 'Usual breakfast', items: [egg], kcal: 140, partial: false },
			{ id: 'm2', name: 'Emptied', items: [], kcal: 0, partial: false }
		];

		it('previews meals, and adds one only once it is picked', async () => {
			const screen = render(AddDialog, { props: props({ meals }) });
			await screen.getByRole('tab', { name: 'Meal' }).click();
			await expect.element(screen.getByText('Egg · 2 each')).toBeVisible();
			await expect.element(screen.getByText('140 kcal')).toBeVisible();
			await expect.element(screen.getByRole('button', { name: 'Add meal' })).toBeDisabled();
			await expect.element(screen.getByRole('radio', { name: /Emptied/ })).toBeDisabled();
			await screen.getByRole('radio', { name: /Usual breakfast/ }).click();
			await expect.element(screen.getByRole('button', { name: 'Add meal' })).toBeEnabled();
			// Filtered out of sight, the picked meal cannot be added by accident.
			await screen.getByLabelText('Search meals').fill('zzz');
			await expect.element(screen.getByText('No meals match “zzz”.')).toBeVisible();
			await expect.element(screen.getByRole('button', { name: 'Add meal' })).toBeDisabled();
		});

		it('shows why a meal was refused and stays open', async () => {
			action.result = {
				type: 'failure',
				data: { errors: { mealId: 'Protein bar no longer has the unit.' } }
			};
			const screen = render(AddDialog, { props: props({ meals }) });
			await screen.getByRole('tab', { name: 'Meal' }).click();
			await screen.getByRole('radio', { name: /Usual breakfast/ }).click();
			await screen.getByRole('button', { name: 'Add meal' }).click();
			await expect.element(screen.getByText('Protein bar no longer has the unit.')).toBeVisible();
		});

		it('links to creating a meal when there are none', async () => {
			const screen = render(AddDialog, { props: props() });
			await screen.getByRole('tab', { name: 'Meal' }).click();
			await expect
				.element(screen.getByRole('link', { name: 'Create a meal' }))
				.toHaveAttribute('href', '/meals/new');
		});

		it('fits four tabs on a phone', async () => {
			await page.viewport(375, 812);
			const screen = render(AddDialog, { props: props({ meals }) });
			const list = screen.getByRole('tablist').element();
			expect(list.scrollWidth).toBeLessThanOrEqual(list.clientWidth);
			for (const tab of list.querySelectorAll('[role="tab"]'))
				expect(tab.scrollWidth).toBeLessThanOrEqual(tab.clientWidth);
		});
	});

	describe('a name with one very long word', () => {
		const long = `Avery${'very'.repeat(20)}longname`;
		const item = {
			kind: 'food' as const,
			foodId: 'f',
			name: long,
			amount: 1,
			unit: 'g',
			units: []
		};
		const cases = {
			Recipe: { recipes: [{ ...props().recipes[0], title: long }] },
			Leftover: { batches: [{ ...props().batches[0], title: long }] },
			Food: {},
			Meal: { meals: [{ id: 'm', name: long, items: [item], kcal: 987, partial: false }] }
		};

		it.each([
			['Recipe', 1440],
			['Recipe', 375],
			['Leftover', 1440],
			['Leftover', 375],
			['Food', 1440],
			['Food', 375],
			['Meal', 1440],
			['Meal', 375]
		] as const)('stays inside the dialog on the %s tab at %i px', async (tab, width) => {
			vi.stubGlobal(
				'fetch',
				vi.fn(async () =>
					Response.json({ foods: [{ id: 'f', name: long, own: true, units: ['g'] }] })
				)
			);
			await page.viewport(width, 812);
			const screen = render(AddDialog, { props: props(cases[tab]) });
			await screen.getByRole('tab', { name: tab }).click();
			if (tab === 'Food') await screen.getByLabelText('Search foods').fill('avery');
			const radio = screen.getByRole('radio', { name: new RegExp(long) });
			await expect.element(radio).toBeInTheDocument();
			const fieldset = radio.element().closest('fieldset')!;
			const form = radio.element().closest('form')!;
			const inner =
				form.getBoundingClientRect().right - parseFloat(getComputedStyle(form).paddingRight);
			for (const el of [fieldset, ...fieldset.querySelectorAll('label, label *')])
				expect(el.getBoundingClientRect().right).toBeLessThanOrEqual(inner + 1);
			expect(fieldset.scrollWidth).toBeLessThanOrEqual(fieldset.clientWidth);
			expectFits();
		});

		/** Nothing in the dialog, its text included, reaches past its edge. */
		const expectFits = () => {
			const dialog = document.querySelector('dialog[open]')!;
			expect(dialog.scrollWidth).toBeLessThanOrEqual(dialog.clientWidth);
			for (const list of dialog.querySelectorAll('fieldset'))
				expect(list.scrollWidth).toBeLessThanOrEqual(list.clientWidth);
		};
		const stubFoods = (names: string[]) =>
			vi.stubGlobal(
				'fetch',
				vi.fn(async () =>
					Response.json({
						foods: names.map((name) => ({ id: name, name, own: true, units: ['g', long] }))
					})
				)
			);
		const open = async (tab: string, over: Record<string, unknown> = {}) => {
			const screen = render(AddDialog, { props: props(over) });
			await screen.getByRole('tab', { name: tab }).click();
			return screen;
		};

		describe.each([1440, 375])('at %i px', (width) => {
			beforeEach(async () => {
				await page.viewport(width, 812);
			});

			it('fits the summary of a picked food and its unit', async () => {
				stubFoods([long]);
				const screen = await open('Food');
				await screen.getByLabelText('Search foods').fill('avery');
				await screen.getByRole('radio', { name: new RegExp(long) }).click();
				await screen.getByLabelText('Amount').fill('2');
				await screen.getByLabelText('Unit').selectOptions(long);
				await expect.element(screen.getByText(`${long}, 2 ${long}`)).toBeVisible();
				expectFits();
			});

			it('fits a search with no matches and the food it creates', async () => {
				stubFoods([]);
				const screen = await open('Food');
				await screen.getByLabelText('Search foods').fill(long);
				await expect.element(screen.getByText(`No foods match “${long}”.`)).toBeVisible();
				expectFits();
				await screen.getByRole('button', { name: `Create “${long}”` }).click();
				await expect
					.element(screen.getByRole('heading', { name: `Create "${long}"` }))
					.toBeVisible();
				expectFits();
			});

			it('fits a recipe and a meal search with no matches', async () => {
				const screen = await open('Recipe', cases.Meal);
				await screen.getByLabelText('Search recipes').fill(long);
				await expect.element(screen.getByText(`No recipes match “${long}”.`)).toBeVisible();
				expectFits();
				await screen.getByRole('tab', { name: 'Meal' }).click();
				await screen.getByLabelText('Search meals').fill(`${long}x`);
				await expect.element(screen.getByText(`No meals match “${long}x”.`)).toBeVisible();
				expectFits();
			});

			it('fits a refused meal', async () => {
				const mealId = `${long} no longer has the unit saved in this meal.`;
				action.result = { type: 'failure', data: { errors: { mealId } } };
				const screen = await open('Meal', cases.Meal);
				await screen.getByRole('radio', { name: new RegExp(long) }).click();
				await screen.getByRole('button', { name: 'Add meal' }).click();
				await expect.element(screen.getByText(mealId)).toBeVisible();
				expectFits();
			});

			it('fits an entry being edited, with its Close button inside', async () => {
				const editing: PlanEntry = {
					id: 'e1',
					date: '2026-10-19',
					slot: 'dinner',
					kind: 'food',
					title: long,
					recipeId: null,
					servings: 1,
					cooked: null,
					drawn: 0,
					batchId: null,
					eatBy: null,
					pastEatBy: false,
					gone: false,
					foodId: 'f',
					amount: 2,
					unit: long,
					units: ['g', long]
				};
				const screen = render(AddDialog, { props: props({ target: null, editing }) });
				await expect.element(screen.getByRole('heading', { name: `Edit ${long}` })).toBeVisible();
				expectFits();
				const close = screen.getByRole('button', { name: 'Close' }).element();
				expect(close.getBoundingClientRect().width).toBeGreaterThanOrEqual(44);
			});
		});
	});

	it('selects a dropped recipe and fills in its servings', async () => {
		const screen = render(AddDialog, { props: props({ presetRecipeId: 'r-chicken' }) });
		await expect.element(screen.getByRole('radio', { name: /Roast chicken/ })).toBeChecked();
		await expect.element(screen.getByLabelText('Servings to cook')).toHaveValue(4);
		await expect.element(screen.getByText(/3 servings go to the fridge/)).toBeVisible();
	});

	it('offers only batches cooked before the slot with servings free', async () => {
		const screen = render(AddDialog, { props: props() });
		await screen.getByRole('tab', { name: 'Leftover' }).click();
		await expect.element(screen.getByRole('radio', { name: /Turkey chili/ })).toBeVisible();
		expect(screen.container.textContent).not.toContain('Sheet-pan salmon');
		expect(screen.container.textContent).not.toContain('Lemon pasta');
	});

	it('lets an over-ask reach the server, which says how many are free', async () => {
		// No browser `max` on Servings: it would block the submit with its own message instead.
		const screen = render(AddDialog, { props: props() });
		await screen.getByRole('tab', { name: 'Leftover' }).click();
		await screen.getByRole('radio', { name: /Turkey chili/ }).click();
		await screen.getByLabelText('Servings').fill('5');
		const input = screen.container.querySelector<HTMLInputElement>('input[name="servings"]');
		expect(input?.checkValidity()).toBe(true);
	});

	it('warns about a batch past its eat-by but still offers it', async () => {
		const screen = render(AddDialog, {
			props: props({ target: { date: '2026-10-24', slot: 'lunch' } })
		});
		await screen.getByRole('tab', { name: 'Leftover' }).click();
		await expect
			.element(screen.getByText('Past eat-by. You can still add it.').first())
			.toBeVisible();
	});

	it('offers to create a food when the search finds none', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => new Response(JSON.stringify({ foods: [] })))
		);
		const screen = render(AddDialog, { props: props() });
		await screen.getByRole('tab', { name: 'Food' }).click();
		await screen.getByLabelText('Search foods').fill('greek yogurt');
		await expect.element(screen.getByText('No foods match “greek yogurt”.')).toBeVisible();
		await screen.getByRole('button', { name: 'Create “greek yogurt”' }).click();
		await expect
			.element(screen.getByLabelText('Name', { exact: true }))
			.toHaveValue('greek yogurt');
		await expect.element(screen.getByLabelText('Calories (kcal)')).toBeVisible();
		await expect.element(screen.getByText('More nutrients (optional)')).toBeVisible();
		await expect.element(screen.getByRole('button', { name: 'Create food and add' })).toBeEnabled();
	});

	it('lists found foods with their units', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(
				async () =>
					new Response(
						JSON.stringify({
							foods: [{ id: 'f1', name: 'Apple', own: false, units: ['g', 'each'] }]
						})
					)
			)
		);
		const screen = render(AddDialog, { props: props() });
		await screen.getByRole('tab', { name: 'Food' }).click();
		await screen.getByLabelText('Search foods').fill('apple');
		await screen.getByRole('radio', { name: /Apple/ }).click();
		const options = [...screen.container.querySelectorAll('select[name="unit"] option')].map(
			(o) => o.textContent
		);
		expect(options).toEqual(['g', 'each']);
	});

	it('edits a cook with its current servings', async () => {
		const editing: PlanEntry = {
			id: 'e1',
			date: '2026-10-19',
			slot: 'dinner',
			kind: 'cook',
			title: 'Turkey chili',
			recipeId: 'r1',
			servings: 2,
			cooked: 6,
			drawn: 3,
			batchId: 'b1',
			eatBy: null,
			pastEatBy: false,
			gone: false,
			foodId: null,
			amount: null,
			unit: null,
			units: []
		};
		const screen = render(AddDialog, { props: props({ target: null, editing }) });
		await expect.element(screen.getByRole('heading', { name: 'Edit Turkey chili' })).toBeVisible();
		await expect.element(screen.getByLabelText('Servings to cook')).toHaveValue(6);
		await expect.element(screen.getByLabelText('Eaten at this meal')).toHaveValue(2);
		await expect.element(screen.getByText(/3 servings from this cook are planned/)).toBeVisible();
		expect(screen.container.querySelector('[role="tablist"]')).toBeNull();
	});

	it('closes without saving on Escape', async () => {
		const onclose = vi.fn();
		const screen = render(AddDialog, { props: props({ onclose }) });
		await expect.element(screen.getByRole('heading', { name: 'Add to Tue dinner' })).toBeVisible();
		await userEvent.keyboard('{Escape}');
		await vi.waitFor(() => expect(onclose).toHaveBeenCalled());
	});
});
