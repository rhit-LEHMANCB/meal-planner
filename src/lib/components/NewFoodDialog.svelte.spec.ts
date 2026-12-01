import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import NewFoodDialog from './NewFoodDialog.svelte';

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
