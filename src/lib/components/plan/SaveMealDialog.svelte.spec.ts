import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import SaveMealDialog from './SaveMealDialog.svelte';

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

const props = () => ({
	target: { date: '2026-10-20', slot: 'breakfast' as const },
	onsaved: vi.fn(),
	onclose: vi.fn()
});
beforeEach(() => {
	action.sent.length = 0;
	action.update.mockClear();
});

describe('SaveMealDialog', () => {
	it('names the slot and sends only the slot and the name', async () => {
		action.result = { type: 'success' };
		const p = props();
		const screen = render(SaveMealDialog, { props: p });
		await expect
			.element(screen.getByRole('heading', { name: 'Save Tue breakfast as a meal' }))
			.toBeVisible();
		await screen.getByLabelText('Name').fill('Usual');
		await screen.getByRole('button', { name: 'Save meal' }).click();
		await expect.poll(() => p.onsaved.mock.calls).toEqual([['Usual']]);
		expect(action.sent[0]).toEqual([
			['date', '2026-10-20'],
			['slot', 'breakfast'],
			['name', 'Usual']
		]);
		// The plan reloads after the dialog closes.
		expect(p.onclose).toHaveBeenCalled();
		expect(action.update).toHaveBeenCalled();
	});

	it('shows a refused name and stays open', async () => {
		action.result = { type: 'failure', data: { errors: { name: 'Enter a name.' } } };
		const p = props();
		const screen = render(SaveMealDialog, { props: p });
		await screen.getByRole('button', { name: 'Save meal' }).click();
		await expect.element(screen.getByText('Enter a name.')).toBeVisible();
		await expect.element(screen.getByLabelText('Name')).toHaveAttribute('aria-invalid', 'true');
		expect(p.onsaved).not.toHaveBeenCalled();
	});
});
