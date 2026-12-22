import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import RecipePhotosInput from './RecipePhotosInput.svelte';

const photo = (name: string, bytes = 10) => new File([new Uint8Array(bytes)], name);

describe('RecipePhotosInput', () => {
	const setup = () => {
		const screen = render(RecipePhotosInput, { id: 'photos' });
		const input = screen.container.querySelector<HTMLInputElement>('input[type="file"]')!;
		const pick = (...files: File[]) => {
			const transfer = new DataTransfer();
			for (const file of files) transfer.items.add(file);
			input.files = transfer.files;
			input.dispatchEvent(new Event('change', { bubbles: true }));
		};
		const names = () => [...input.files!].map((f) => f.name);
		return { screen, input, pick, names };
	};

	it('adds later picks to earlier ones and sends them all', async () => {
		const { screen, pick, names } = setup();
		pick(photo('front.jpg'));
		await expect.element(screen.getByText('Photo 1: front.jpg')).toBeVisible();
		pick(photo('back.jpg'));
		await expect.element(screen.getByText('Photo 2: back.jpg')).toBeVisible();
		expect(names()).toEqual(['front.jpg', 'back.jpg']);

		pick(); // A cancelled picker keeps the photos.
		expect(names()).toEqual(['front.jpg', 'back.jpg']);

		await screen.getByRole('button', { name: 'Remove photo 1' }).click();
		expect(names()).toEqual(['back.jpg']);
	});

	it('stops at four photos', async () => {
		const { screen, pick, names } = setup();
		pick(...['a', 'b', 'c', 'd', 'e'].map((n) => photo(n)));
		await expect.element(screen.getByRole('alert')).toHaveTextContent('Only 4 photos');
		expect(names()).toEqual(['a', 'b', 'c', 'd']);
	});

	it('blocks photos that are too large together', async () => {
		const { screen, input, pick } = setup();
		pick(photo('a', 3 * 1024 * 1024), photo('b', 3 * 1024 * 1024));
		await expect.element(screen.getByRole('alert')).toHaveTextContent('larger than 5 MB');
		expect(input.checkValidity()).toBe(false);
	});
});
