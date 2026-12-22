// Multi-photo picking and the server's refusals. Nothing here may use an AI import.
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { aiLeft, sleep } from '../ai-recipe-import/support';
import { credentials, open, shot, signIn } from './support';

test.describe.configure({ mode: 'default' });
test.setTimeout(180_000);

let context: BrowserContext;
let page: Page;
let start = 0;
test.beforeAll(async ({ browser }) => {
	context = await browser.newContext();
	page = await context.newPage();
	await signIn(page, credentials().user);
	start = await aiLeft(page);
});
test.afterAll(async () => context.close());

/** Bytes that start like a JPEG but hold no picture. */
const junk = (name: string, size = 2000) => ({
	name,
	mimeType: 'image/jpeg',
	buffer: Buffer.concat([
		Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16]),
		Buffer.from('JFIF'),
		Buffer.alloc(size)
	])
});

/** A real, noisy JPEG drawn by the browser. */
const noisy = async (name: string, w: number, h: number) => {
	const p = await context.newPage();
	const url = await p.evaluate(
		([w, h]) => {
			const c = document.createElement('canvas');
			c.width = w;
			c.height = h;
			const ctx = c.getContext('2d')!;
			const img = ctx.createImageData(w, h);
			for (let i = 0; i < img.data.length; i++)
				img.data[i] = i % 4 === 3 ? 255 : Math.random() * 255;
			ctx.putImageData(img, 0, 0);
			return c.toDataURL('image/jpeg', 0.95);
		},
		[w, h] as const
	);
	await p.close();
	return { name, mimeType: 'image/jpeg', buffer: Buffer.from(url.split(',')[1], 'base64') };
};

test('photos added one at a time or together are all listed, capped at 4', async () => {
	await open(page, '/recipes/import?source=photo');
	const input = page.getByLabel('Photos of the recipe');
	const list = page.getByRole('list', { name: 'Chosen photos' }).getByRole('listitem');
	const go = page.getByRole('button', { name: 'Import photos' });
	await input.setInputFiles(await noisy('qa-front.jpg', 400, 300));
	await expect(list).toHaveCount(1);
	await expect(go).toBeEnabled();
	await input.setInputFiles(await noisy('qa-back.jpg', 400, 300));
	await expect(list).toHaveCount(2);
	await shot(page, 'recipe-import-front-and-back-listed-one-at-a-time');
	expect(await input.evaluate((el: HTMLInputElement) => el.files!.length)).toBe(2);
	await page.getByRole('button', { name: 'Remove photo 1' }).click();
	await expect(list).toHaveCount(1);
	await expect(list).toContainText('qa-back');
	await input.setInputFiles([
		junk('qa-a.jpg'),
		junk('qa-b.jpg'),
		junk('qa-c.jpg'),
		junk('qa-d.jpg')
	]);
	await expect(go).toBeEnabled({ timeout: 30_000 });
	await expect(list).toHaveCount(4);
	await expect(page.getByText('Only 4 photos can be added.')).toBeVisible();
	expect(await input.evaluate((el: HTMLInputElement) => el.files!.length)).toBe(4);
	await shot(page, 'recipe-import-photos-together-capped-at-4');
});

test('large photos added together are shrunk under 5 MB', async () => {
	const big = [await noisy('qa-big1.jpg', 3600, 2700), await noisy('qa-big2.jpg', 3600, 2700)];
	console.log(`NOTE original sizes ${big.map((b) => b.buffer.length)}`);
	await open(page, '/recipes/import?source=photo');
	const input = page.getByLabel('Photos of the recipe');
	await input.setInputFiles(big);
	await expect(page.getByRole('list', { name: 'Chosen photos' }).getByRole('listitem')).toHaveCount(
		2
	);
	const sizes = await input.evaluate((el: HTMLInputElement) => [...el.files!].map((f) => f.size));
	console.log(`NOTE after shrink ${sizes}`);
	await shot(page, 'recipe-import-large-photos-shrunk');
	expect(sizes[0] + sizes[1]).toBeLessThan(5 * 1024 * 1024);
});

/** Sends files with scripting off, so only the server's checks apply. */
const sendRaw = async (
	browser: import('@playwright/test').Browser,
	files: ReturnType<typeof junk>[],
	name: string
) => {
	const ctx = await browser.newContext({
		javaScriptEnabled: false,
		storageState: await context.storageState()
	});
	const p = await ctx.newPage();
	let text = '';
	for (let i = 0; i < 2; i++) {
		await p.goto('/recipes/import?source=photo');
		await p.getByLabel('Photos of the recipe').setInputFiles(files);
		await p.getByRole('button', { name: 'Import photos' }).click();
		await expect(p.getByRole('alert').first()).toBeVisible({ timeout: 55_000 });
		text = ((await p.getByRole('alert').first().textContent()) ?? '').trim();
		if (!/wait a few seconds/i.test(text)) break;
		await sleep(11_000);
	}
	await shot(p, name);
	await ctx.close();
	console.log(`NOTE ${name}: ${text}`);
	return text;
};

test('5 photos reaching the server are refused and use no AI import', async ({ browser }) => {
	const files = [1, 2, 3, 4, 5].map((n) => junk(`qa-${n}.jpg`));
	expect(await sendRaw(browser, files, 'recipe-import-too-many-photos')).toMatch(/4 photos/i);
	expect(await aiLeft(page)).toBe(start);
});

test('photos over 5 MB together are refused and use no AI import', async ({ browser }) => {
	await sleep(11_000);
	const files = [junk('qa-1.jpg', 2_800_000), junk('qa-2.jpg', 2_800_000)];
	expect(await sendRaw(browser, files, 'recipe-import-over-5mb-together')).toMatch(/5 MB/);
	expect(await aiLeft(page)).toBe(start);
});

test('a text file among the photos is refused and uses no AI import', async ({ browser }) => {
	await sleep(11_000);
	const files = [
		junk('qa-1.jpg'),
		{ name: 'qa-2.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('2 cups flour') }
	];
	expect(await sendRaw(browser, files, 'recipe-import-wrong-type-among-photos')).toContain(
		'JPEG, PNG or WebP'
	);
	expect(await aiLeft(page)).toBe(start);
});
