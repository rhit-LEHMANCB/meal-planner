import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { EMPTY_FOOD_FORM } from '$lib/domain/food-form';
import Page from './+page.svelte';

describe('Add food page', () => {
	it('keeps the label notices when saving the filled form fails', async () => {
		const values = { ...EMPTY_FOOD_FORM, servingGrams: '355' };
		const data = { values: EMPTY_FOOD_FORM, labelsLeft: 17, labelLimit: 20 };
		const notices = [{ kind: 'volume', text: 'Estimated from mL.' }];
		const props = (form: unknown) => ({ data, form, params: {} }) as never;
		const screen = render(Page, props({ values, notices }));
		await expect.element(screen.getByText('Estimated from mL.')).toBeVisible();
		await screen.rerender(props({ values, errors: { name: 'Name is required.' } }));
		await expect.element(screen.getByText('Name is required.')).toBeVisible();
		await expect.element(screen.getByText('Estimated from mL.')).toBeVisible();
	});
});
