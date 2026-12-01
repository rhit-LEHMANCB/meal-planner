import type { Page } from '@playwright/test';
import { test, expect, open, shot, foodId } from './support';

const CAP = 'layout';
test.use({ actionTimeout: 15_000 });

// The shared page fixture creates its own 1440 px context, so size the phone here.
test.beforeEach(async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
});

/** Horizontal overflow and elements sticking out of the viewport, ignoring sr-only content. */
const overflow = (page: Page) =>
	page.evaluate(() => {
		const vw = document.documentElement.clientWidth;
		const out: string[] = [];
		for (const el of Array.from(document.querySelectorAll<HTMLElement>('body *'))) {
			const r = el.getBoundingClientRect();
			if (r.width <= 2 || r.height <= 2) continue;
			if (r.right > vw + 1 || r.left < -1) {
				// Ignore content inside a scroll container of its own.
				let scrolls = false;
				for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
					const o = getComputedStyle(a).overflowX;
					if (o === 'auto' || o === 'scroll' || o === 'hidden') scrolls = true;
				}
				if (!scrolls) out.push(`${el.tagName.toLowerCase()}.${String(el.className).slice(0, 40)}`);
			}
		}
		return {
			scrollWidth: document.documentElement.scrollWidth,
			vw,
			out: out.slice(0, 8)
		};
	});

const check = async (page: Page, slug: string) => {
	const o = await overflow(page);
	await shot(page, CAP, slug);
	expect(o.scrollWidth, JSON.stringify(o)).toBeLessThanOrEqual(o.vw);
	expect(o.out, JSON.stringify(o)).toEqual([]);
};

test('Phone: /foods list', async ({ page }) => {
	await open(page, '/foods');
	await check(page, 'phone-foods-list');
});

test('Phone: empty search state', async ({ page }) => {
	await open(page, '/foods?q=zzqx-nothing');
	await check(page, 'phone-foods-empty-search');
});

test('Phone: own food page', async ({ page }) => {
	const id = await foodId(page, 'qa-mf-bar');
	await open(page, `/foods/${id}`);
	await check(page, 'phone-food-page');
});

test('Phone: delete confirmation dialog', async ({ page }) => {
	const id = await foodId(page, 'qa-mf-bar');
	await open(page, `/foods/${id}`);
	await page.getByRole('button', { name: 'Delete', exact: true }).click();
	await expect(page.getByRole('dialog')).toBeVisible();
	await check(page, 'phone-delete-dialog');
	await page.getByRole('button', { name: 'Cancel' }).click();
});

test('Phone: shared food page', async ({ page }) => {
	const res = await page.request.get('/plan/foods?q=Broccoli, raw');
	const f = ((await res.json()) as { foods: { id: string; name: string; own: boolean }[] }).foods.find(
		(x) => x.name === 'Broccoli, raw' && !x.own
	)!;
	await open(page, `/foods/${f.id}`);
	await check(page, 'phone-shared-food-page');
});

test('Phone: edit form', async ({ page }) => {
	const id = await foodId(page, 'qa-mf-bar');
	await open(page, `/foods/${id}/edit`);
	await page.getByText('More nutrients (optional)').click();
	await check(page, 'phone-edit-form');
});

test('Phone: new food form with errors', async ({ page }) => {
	await open(page, '/foods/new');
	await page.getByRole('button', { name: 'Save food' }).click();
	await expect(page.locator('.field-error').first()).toBeVisible();
	await check(page, 'phone-new-form-errors');
});

test('Phone: New food dialog in the quick log', async ({ page }) => {
	await open(page, '/nutrition?week=2032-03-01');
	await page.getByRole('radio', { name: 'Food' }).check();
	await page.getByRole('button', { name: 'New food' }).click();
	await expect(page.getByRole('dialog')).toBeVisible();
	await check(page, 'phone-quick-log-new-food-dialog');
});

test('Phone: Nutrition page with extras', async ({ page }) => {
	await open(page, '/nutrition?week=2032-03-22');
	await check(page, 'phone-nutrition-extras');
});

test('Phone: nav has My foods', async ({ page }) => {
	await open(page, '/recipes');
	await page.getByRole('button', { name: 'Menu' }).click();
	const link = page.getByRole('link', { name: 'My foods' }).first();
	await expect(link).toBeVisible();
	await shot(page, CAP, 'phone-nav');
});
