import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import LabelPhotoPanel from './LabelPhotoPanel.svelte';

const props = { left: 17, limit: 20 };

describe('LabelPhotoPanel', () => {
	afterEach(() => vi.unstubAllGlobals());

	it('shows the count and no notices before a read', async () => {
		const screen = render(LabelPhotoPanel, props);
		await expect.element(screen.getByText('17 of 20 label reads left today.')).toBeVisible();
		expect(screen.container.querySelector('.notice')).toBeNull();
	});

	it('announces each thing to check after a read', async () => {
		const screen = render(LabelPhotoPanel, {
			...props,
			notices: [
				{ kind: 'volume', text: 'Estimated from mL.' },
				{ kind: 'unreadable', text: 'Left blank: sodium.' }
			]
		});
		await expect.element(screen.getByRole('status')).toHaveTextContent('Filled from the label.');
		await expect.element(screen.getByRole('status')).toHaveTextContent('Estimated from mL.');
		await expect.element(screen.getByRole('status')).toHaveTextContent('Left blank: sodium.');
	});

	it('announces a failure', async () => {
		const screen = render(LabelPhotoPanel, { ...props, failure: 'Only US labels.' });
		await expect.element(screen.getByRole('alert')).toHaveTextContent('Only US labels.');
	});

	it('keeps the things to check when a later read fails', async () => {
		const screen = render(LabelPhotoPanel, {
			...props,
			failure: 'Please wait.',
			notices: [{ kind: 'volume', text: 'Estimated from mL.' }]
		});
		await expect.element(screen.getByText('Estimated from mL.')).toBeVisible();
		expect(screen.container.textContent).not.toContain('Filled from the label.');
	});

	it('refuses a photo that is too large before sending it', async () => {
		const fetch = vi.fn();
		vi.stubGlobal('fetch', fetch);
		const screen = render(LabelPhotoPanel, props);
		const input = screen.container.querySelector<HTMLInputElement>('input[type="file"]')!;
		const transfer = new DataTransfer();
		transfer.items.add(new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'label.heic'));
		input.files = transfer.files;
		await screen.getByRole('button', { name: 'Read label' }).click();
		await expect.element(screen.getByRole('alert')).toHaveTextContent('larger than 5 MB');
		expect(fetch).not.toHaveBeenCalled();
	});

	it('stays on the page when the request itself fails', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => {
				throw new TypeError('Failed to fetch');
			})
		);
		const screen = render(LabelPhotoPanel, props);
		const input = screen.container.querySelector<HTMLInputElement>('input[type="file"]')!;
		const transfer = new DataTransfer();
		transfer.items.add(new File(['x'], 'label.jpg', { type: 'image/jpeg' }));
		input.files = transfer.files;
		await screen.getByRole('button', { name: 'Read label' }).click();
		await expect.element(screen.getByRole('alert')).toHaveTextContent('Check your connection');
		await expect.element(screen.getByRole('button', { name: 'Read label' })).toBeEnabled();
	});

	it('sends the photo with what is typed in the food form', async () => {
		const foodForm = document.createElement('form');
		foodForm.innerHTML = '<input name="name" value="Oats"><input name="unitName" value="scoop">';
		let respond: (response: Response) => void = () => {};
		const fetch = vi.fn(() => new Promise<Response>((resolve) => (respond = resolve)));
		vi.stubGlobal('fetch', fetch);
		const screen = render(LabelPhotoPanel, { ...props, foodForm });
		const input = screen.container.querySelector<HTMLInputElement>('input[type="file"]')!;
		const transfer = new DataTransfer();
		transfer.items.add(new File(['x'], 'label.jpg', { type: 'image/jpeg' }));
		input.files = transfer.files;
		await screen.getByRole('button', { name: 'Read label' }).click();
		await expect.element(screen.getByRole('button', { name: 'Reading label…' })).toBeDisabled();
		const [url, init] = fetch.mock.calls[0] as unknown as [URL, RequestInit];
		expect(String(url)).toContain('?/read');
		const body = init.body as FormData;
		expect((body.get('photo') as File).name).toBe('label.jpg');
		expect([body.get('name'), body.get('unitName')]).toEqual(['Oats', 'scoop']);
		respond(new Response(JSON.stringify({ type: 'failure', status: 422, data: '[{}]' })));
		await expect.element(screen.getByRole('button', { name: 'Read label' })).toBeEnabled();
	});
});
