// Very long unbroken words in user-entered names must not push anything out of its container:
// the plan's Add dialog, My foods, food and meal pages, delete confirmations and the saved notice.
// Ordinary names must still stay whole. Layout is measured, and screenshots are saved to look at.
import type { Locator, Page } from '@playwright/test';
import {
	addCook,
	addExistingFood,
	createFood,
	createMeal,
	createRecipe,
	dialog,
	entries,
	expect,
	nm,
	open,
	openAdd,
	openWeek,
	test,
	WEEKS
} from './support';

test.setTimeout(420_000);
test.beforeEach(({ page }) => page.setDefaultTimeout(20_000));

const DIR = 'openspec/changes/saved-meals/qa/screenshots-2';
const WIDTHS = [
	[1440, 1000],
	[375, 812]
] as const;

const FOOD_WORD =
	'Pneumonoultramicroscopicsilicovolcanoconiosisflavouredoatmealporridgewithcinnamon';
const RECIPE_WORD =
	'Llanfairpwllgwyngyllgogerychwyrndrobwllllantysiliogogogochbreakfastcasserolebakedslowly';
const MEAL_WORD =
	'Supercalifragilisticexpialidocioussundaybrunchplatterwitheverythingfromthefarmersmarketstall';
const NO_MATCH = 'Zzqxvbnmwk'.repeat(7);

/** Everything visible that reaches past `target`, its containers or the window, and every sideways scroller. */
const measure = (target: Locator) =>
	target.evaluate((root: HTMLElement) => {
		const doc = document.documentElement;
		const isDialog = root.tagName === 'DIALOG';
		const box = root.getBoundingClientRect();
		const left = isDialog ? Math.max(0, box.left) : 0;
		const right = isDialog ? Math.min(doc.clientWidth, box.right) : doc.clientWidth;
		const shown = (e: Element) =>
			!e.closest('.sr-only, option') && e.checkVisibility() && e.getClientRects().length > 0;
		const describe = (e: Element) =>
			`${e.tagName.toLowerCase()} "${(e.textContent ?? '').trim().slice(0, 40)}"`;
		const all = [root, ...root.querySelectorAll<HTMLElement>('*')].filter(shown) as HTMLElement[];
		const scrollers: string[] = [];
		const lists: string[] = [];
		const offenders: string[] = [];
		for (const e of all) {
			const style = getComputedStyle(e);
			if (e === root || e.matches('fieldset, ul, ol, [role="tabpanel"]')) {
				lists.push(`${e.tagName.toLowerCase()} ${e.scrollWidth}/${e.clientWidth}`);
				if (e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0)
					scrollers.push(`${describe(e)} ${e.scrollWidth}>${e.clientWidth}`);
			} else if (
				style.overflowX !== 'visible' &&
				!e.matches('input, select, textarea, svg, svg *') &&
				e.scrollWidth > e.clientWidth + 1
			)
				scrollers.push(`${describe(e)} ${e.scrollWidth}>${e.clientWidth}`);
			const r = e.getBoundingClientRect();
			if (r.width > 1 && (r.right > right + 0.5 || r.left < left - 0.5))
				offenders.push(`${describe(e)} ${Math.round(r.left)}..${Math.round(r.right)}`);
		}
		const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
		for (let n = walker.nextNode(); n; n = walker.nextNode()) {
			const parent = n.parentElement!;
			if (!n.nodeValue?.trim() || !shown(parent)) continue;
			const range = document.createRange();
			range.selectNodeContents(n);
			for (const r of range.getClientRects()) {
				let limit = right;
				for (let a: Element | null = parent; a && a !== root; a = a.parentElement)
					if (!['inline', 'contents'].includes(getComputedStyle(a).display))
						limit = Math.min(limit, a.getBoundingClientRect().right);
				if (r.right > limit + 1) {
					offenders.push(
						`text "${n.nodeValue.trim().slice(0, 40)}" +${Math.round(r.right - limit)}`
					);
					break;
				}
			}
		}
		return {
			page: doc.scrollWidth - doc.clientWidth,
			root: `${root.scrollWidth}/${root.clientWidth}`,
			lists,
			scrollers,
			offenders: offenders.slice(0, 8)
		};
	});

const snap = async (page: Page, slug: string, clipTo?: Locator, viewportOnly = false) => {
	await page.evaluate(() => {
		const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
		for (let n = walker.nextNode(); n; n = walker.nextNode())
			if (n.nodeValue && /\S+@\S+/.test(n.nodeValue))
				n.nodeValue = n.nodeValue.replace(/\S+@\S+/g, 'qa-user@example.test');
	});
	const size = page.viewportSize()!;
	const path = `${DIR}/${slug}-${size.width}.png`;
	if (clipTo && size.width > 600) {
		const b = (await clipTo.boundingBox())!;
		const x = Math.max(0, b.x - 40);
		const y = Math.max(0, b.y - 20);
		await page.screenshot({
			path,
			clip: {
				x,
				y,
				width: Math.min(size.width - x, b.width + 80),
				height: Math.min(size.height - y, b.height + 40)
			}
		});
	} else await page.screenshot({ path, fullPage: !clipTo && !viewportOnly, scale: 'css' });
};

/**
 * Measures a state, saves its screenshot and records (without stopping) anything that sticks out.
 * With the Add dialog or the plan's notice as `target`, only that is judged: the plan page behind it
 * holds the other tests' long names and is recorded by the last test instead.
 */
const check = async (page: Page, slug: string, target?: Locator) => {
	const width = page.viewportSize()!.width;
	const m = await measure(target ?? page.locator('body'));
	console.log(`M ${slug} ${width} ${JSON.stringify(m)}`);
	const isDialog = target && (await target.evaluate((e) => e.tagName === 'DIALOG'));
	await snap(page, slug, isDialog ? target : undefined, !!target);
	if (!target)
		expect.soft(m.page, `${slug} ${width}: page scrolls sideways`).toBeLessThanOrEqual(0);
	expect.soft(m.scrollers, `${slug} ${width}: sideways scrolling`).toEqual([]);
	expect.soft(m.offenders, `${slug} ${width}: sticks out`).toEqual([]);
};

/** The short labels beside long names must be on screen inside the dialog. */
const labelsVisible = async (page: Page, slug: string, text: RegExp) => {
	const d = dialog(page);
	const found = d.getByText(text);
	expect.soft(await found.count(), `${slug}: ${text} present`).toBeGreaterThan(0);
	const box = (await d.boundingBox())!;
	const sizes: string[] = [];
	for (const label of await found.all()) {
		await label.scrollIntoViewIfNeeded();
		await expect.soft(label).toBeInViewport({ ratio: 1 });
		const b = (await label.boundingBox())!;
		sizes.push(`${Math.round(b.width)}x${Math.round(b.height)}`);
		expect.soft(b.x + b.width, `${slug}: ${text} inside`).toBeLessThanOrEqual(box.x + box.width);
	}
	console.log(`L ${slug} ${page.viewportSize()!.width} ${text} ${sizes.join(' ')}`);
};

const tab = (page: Page, name: string) => dialog(page).getByRole('tab', { name }).click();

test('Add dialog: recipe, food and meal tabs with long names', async ({ page }) => {
	const food = nm(`ln-a-${FOOD_WORD}`);
	const plain = nm('ln-a-Toast');
	const recipe = nm(`ln-a-${RECIPE_WORD}`);
	const meal = nm(`ln-a-${MEAL_WORD}`);
	await createFood(page, food, 900);
	await createFood(page, plain, 100);
	await createRecipe(page, recipe, 12);
	await createMeal(page, meal, [
		{ food, amount: '250', unit: 'g' },
		{ food: plain, amount: '10', unit: 'g' }
	]);
	for (const [w, h] of WIDTHS) {
		await page.setViewportSize({ width: w, height: h });
		await openWeek(page, WEEKS.long);
		await openAdd(page, 'Wed dinner');
		const d = dialog(page);
		await d.getByLabel('Search recipes').fill(recipe);
		await d.getByRole('radio', { name: new RegExp(recipe) }).check();
		await check(page, 'add-recipe', d);
		await labelsVisible(page, 'add-recipe', /^makes 12$/);
		await d.getByLabel('Search recipes').fill(NO_MATCH);
		await expect(d.getByText(/No recipes match/)).toBeVisible();
		await check(page, 'add-recipe-nomatch', d);

		await tab(page, 'Meal');
		await d.getByLabel('Search meals').fill(meal);
		await d.getByRole('radio', { name: new RegExp(meal) }).check();
		await check(page, 'add-meal', d);
		await labelsVisible(page, 'add-meal', /kcal/);
		await d.getByLabel('Search meals').fill(NO_MATCH);
		await expect(d.getByText(/No meals match/)).toBeVisible();
		await check(page, 'add-meal-nomatch', d);

		await tab(page, 'Food');
		await d.getByLabel('Search foods').fill(food);
		await d.getByRole('radio', { name: new RegExp(food) }).check();
		await check(page, 'add-food', d);
		await labelsVisible(page, 'add-food', /^your food$/);
		await d.getByLabel('Amount').fill('1234.5');
		const summary = d.getByText(`${food}, `);
		await expect(summary).toBeVisible();
		await summary.scrollIntoViewIfNeeded();
		await check(page, 'add-food-summary', d);
		await d.getByLabel('Search foods').fill(NO_MATCH);
		await expect(d.getByText(/No foods match/)).toBeVisible();
		await check(page, 'add-food-nomatch', d);
		await d.getByRole('button', { name: `Create “${NO_MATCH}”` }).click();
		await expect(d.getByRole('heading', { name: `Create "${NO_MATCH}"` })).toBeVisible();
		await check(page, 'add-food-create', d);
		await d.getByRole('button', { name: 'Create food and add' }).scrollIntoViewIfNeeded();
		await check(page, 'add-food-create-bottom', d);
		await page.keyboard.press('Escape');
	}
});

test('Add dialog: leftover tab and editing entries with long names', async ({ page }) => {
	const food = nm(`ln-e-${FOOD_WORD}`);
	const recipe = nm(`ln-e-${RECIPE_WORD}`);
	await createFood(page, food, 900);
	await createRecipe(page, recipe, 4);
	await openWeek(page, WEEKS.longEdit);
	await addCook(page, 'Mon dinner', recipe, 6, 1);
	await addExistingFood(page, 'Mon lunch', food, '100');
	await openAdd(page, 'Tue lunch');
	await tab(page, 'Leftover');
	await dialog(page)
		.getByRole('radio', { name: new RegExp(recipe) })
		.check();
	await dialog(page).getByRole('button', { name: 'Add leftover' }).click();
	await expect(dialog(page)).toHaveCount(0);
	await expect(entries(page, 'Tue lunch')).toHaveCount(1);
	for (const [w, h] of WIDTHS) {
		await page.setViewportSize({ width: w, height: h });
		await openWeek(page, WEEKS.longEdit);
		const d = dialog(page);
		await openAdd(page, 'Tue dinner');
		await tab(page, 'Leftover');
		await d.getByRole('radio', { name: new RegExp(recipe) }).check();
		await check(page, 'add-leftover', d);
		await labelsVisible(page, 'add-leftover', /^\d+ free$/);
		await page.keyboard.press('Escape');
		for (const [slug, button] of [
			['edit-food', `Edit ${food}, Mon lunch`],
			['edit-cook', `Edit ${recipe}, Mon dinner`],
			['edit-leftover', `Edit leftover ${recipe}, Tue lunch`]
		]) {
			await page.getByRole('button', { name: button }).filter({ visible: true }).click();
			await expect(d.getByRole('heading', { name: /^Edit / })).toBeVisible();
			await expect.soft(d.getByRole('button', { name: 'Close' })).toBeInViewport({ ratio: 1 });
			await check(page, slug, d);
			await d.getByRole('button', { name: 'Close' }).click();
			await expect(d).toHaveCount(0);
		}
	}
});

test('Add dialog: a refused meal with long names', async ({ page }) => {
	const bar = nm(`ln-r-${FOOD_WORD}`);
	const barId = await createFood(page, bar, 400, [['bar', 50]]);
	const meal = nm(`ln-r-${MEAL_WORD}`);
	await createMeal(page, meal, [{ food: bar, amount: '1', unit: 'bar' }]);
	await open(page, `/foods/${barId}/edit`);
	await page.getByRole('button', { name: 'Remove unit bar' }).click();
	await page.getByRole('button', { name: /^Save/ }).click();
	await page.waitForURL(new RegExp(`/foods/${barId}$`));
	for (const [w, h] of WIDTHS) {
		await page.setViewportSize({ width: w, height: h });
		await openWeek(page, WEEKS.longRefused);
		await openAdd(page, 'Mon breakfast');
		const d = dialog(page);
		await tab(page, 'Meal');
		await d.getByLabel('Search meals').fill(meal);
		await d.getByRole('radio', { name: new RegExp(meal) }).check();
		await d.getByRole('button', { name: 'Add meal' }).click();
		const alert = d.getByRole('alert').first();
		await expect(alert).toContainText(bar);
		await alert.scrollIntoViewIfNeeded();
		await check(page, 'add-meal-refused', d);
		await page.keyboard.press('Escape');
	}
	await openWeek(page, WEEKS.longRefused);
	await expect(entries(page, 'Mon breakfast')).toHaveCount(0);
});

test('My foods, food page, My meals, meal page and delete confirmations', async ({ page }) => {
	const food = nm(`ln-p-${FOOD_WORD}`);
	const recipe = nm(`ln-p-${RECIPE_WORD}`);
	const meal = nm(`ln-p-${MEAL_WORD}`);
	const foodId = await createFood(page, food, 900, [['each', 50]]);
	await createRecipe(page, recipe, 4);
	const mealId = await createMeal(page, meal, [
		{ food, amount: '2', unit: 'each' },
		{ recipe, n: '1' }
	]);
	for (const [w, h] of WIDTHS) {
		await page.setViewportSize({ width: w, height: h });
		await open(page, `/foods?q=${food}`);
		await expect(page.getByRole('link', { name: new RegExp(food) })).toBeVisible();
		await check(page, 'myfoods');
		await open(page, '/foods');
		await check(page, 'myfoods-all');
		await open(page, `/foods?q=${NO_MATCH}`);
		await expect(page.getByText(/No foods of yours match/)).toBeVisible();
		await check(page, 'myfoods-nomatch');

		await open(page, `/foods/${foodId}`);
		await expect(page.locator('[data-units]')).toContainText('each');
		await check(page, 'food-page');
		await page.getByRole('button', { name: 'Delete', exact: true }).click();
		await expect(dialog(page).locator('[data-usage]')).toContainText('1 saved meal');
		await check(page, 'food-delete', dialog(page));
		await dialog(page).getByRole('button', { name: 'Cancel' }).click();

		await open(page, '/meals');
		await check(page, 'meals');
		await open(page, `/meals/${mealId}`);
		await check(page, 'meal-page');
		await page.locator('#meal-food-search').fill(food);
		await page.getByRole('button', { name: 'Search', exact: true }).click();
		await expect(page.getByRole('list', { name: 'Foods found' })).toBeVisible();
		await check(page, 'meal-search');
		await page.locator('#meal-food-search').fill(NO_MATCH);
		await page.getByRole('button', { name: 'Search', exact: true }).click();
		await expect(page.getByText('No foods match.')).toBeVisible();
		await check(page, 'meal-search-nomatch');
		await page.locator('#meal-recipe').selectOption({ label: recipe });
		await check(page, 'meal-recipe-choice');
		await page.getByRole('button', { name: 'Delete', exact: true }).click();
		await expect(dialog(page)).toContainText(meal);
		await check(page, 'meal-delete', dialog(page));
		await dialog(page).getByRole('button', { name: 'Cancel' }).click();
	}
});

test('Saved notice keeps a long meal name inside the page', async ({ page }) => {
	const food = nm('ln-n-Egg');
	await createFood(page, food, 100);
	await openWeek(page, WEEKS.longNotice);
	await addExistingFood(page, 'Mon breakfast', food, '50');
	for (const [w, h] of WIDTHS) {
		await page.setViewportSize({ width: w, height: h });
		const name = nm(`ln-n${w}-${MEAL_WORD}${'longer'.repeat(5)}`).slice(0, 120);
		await openWeek(page, WEEKS.longNotice);
		await page
			.getByRole('button', { name: 'Save Mon breakfast as a meal' })
			.filter({ visible: true })
			.click();
		await dialog(page).getByLabel('Name').fill(name);
		await check(page, 'save-as-meal-dialog', dialog(page));
		await dialog(page).getByRole('button', { name: 'Save meal' }).click();
		const notice = page.getByRole('status').filter({ hasText: 'Saved' });
		await expect(notice).toContainText(name);
		await notice.scrollIntoViewIfNeeded();
		await check(page, 'saved-notice', notice);
	}
});

/** How many lines each occurrence of `word` takes among the visible text in `root`. */
const linesOf = (root: Locator, word: string) =>
	root.evaluate((el, word) => {
		const out: number[] = [];
		const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
		for (let n = walker.nextNode(); n; n = walker.nextNode()) {
			const at = n.nodeValue!.indexOf(word);
			if (at < 0 || !n.parentElement!.checkVisibility()) continue;
			const range = document.createRange();
			range.setStart(n, at);
			range.setEnd(n, at + word.length);
			out.push(new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size);
		}
		return out;
	}, word);

test('Ordinary names stay whole in the week grid and look normal elsewhere', async ({ page }) => {
	const words = ['Strawberries', 'Cauliflower', 'Blueberries', 'Pomegranates'];
	const cook = 'Quesadillas';
	const names = words.map((word) => nm(`ln-g ${word}`));
	const recipe = nm(`ln-g ${cook}`);
	const ids = [];
	for (const n of names) ids.push(await createFood(page, n, 100));
	await createRecipe(page, recipe, 4);
	const meal = nm('ln-g Usual breakfast');
	const mealId = await createMeal(page, meal, [{ food: names[0], amount: '100', unit: 'g' }]);
	await page.setViewportSize({ width: 1280, height: 900 });
	await openWeek(page, WEEKS.longGrid);
	const days = ['Mon', 'Tue', 'Wed', 'Thu'];
	for (const [i, n] of names.entries())
		await addExistingFood(page, `${days[i]} breakfast`, n, '100');
	await addCook(page, 'Fri dinner', recipe, 4, 1);
	await openAdd(page, 'Sat lunch');
	await tab(page, 'Leftover');
	await dialog(page)
		.getByRole('radio', { name: new RegExp(recipe) })
		.check();
	await dialog(page).getByRole('button', { name: 'Add leftover' }).click();
	await expect(dialog(page)).toHaveCount(0);

	for (const width of [1280, 1440, 1024]) {
		await page.setViewportSize({ width, height: 900 });
		await openWeek(page, WEEKS.longGrid);
		const grid = page.getByRole('region', { name: 'Week grid' });
		const textWidth = await grid
			.getByTestId('plan-entry')
			.first()
			.locator('button span')
			.first()
			.evaluate((e) => e.parentElement!.clientWidth - 46);
		const result: Record<string, number[]> = {};
		for (const word of [...words, cook]) result[word] = await linesOf(grid, word);
		console.log(`G ${width} textWidth=${textWidth} ${JSON.stringify(result)}`);
		const fit = await grid.evaluate((e) => ({
			grid: `${e.scrollWidth}/${e.clientWidth}`,
			page: document.documentElement.scrollWidth - document.documentElement.clientWidth
		}));
		console.log(`F ${width} ${JSON.stringify(fit)}`);
		await snap(page, 'ordinary-grid');
		if (width >= 1280)
			for (const [word, lines] of Object.entries(result)) {
				expect.soft(lines.length, `${word} shown at ${width}`).toBeGreaterThan(0);
				expect.soft(lines, `${word} whole at ${width}`).toEqual(lines.map(() => 1));
			}
	}

	for (const [w, h] of WIDTHS) {
		await page.setViewportSize({ width: w, height: h });
		await openWeek(page, WEEKS.longGrid);
		await openAdd(page, 'Sun dinner');
		const d = dialog(page);
		await d.getByLabel('Search recipes').fill(recipe);
		await d.getByRole('radio', { name: new RegExp(recipe) }).check();
		await check(page, 'ordinary-add-recipe', d);
		await tab(page, 'Food');
		await d.getByLabel('Search foods').fill(names[0]);
		await d.getByRole('radio', { name: new RegExp(names[0]) }).check();
		await d.getByLabel('Amount').fill('100');
		await check(page, 'ordinary-add-food', d);
		await tab(page, 'Meal');
		await d.getByLabel('Search meals').fill(meal);
		await d.getByRole('radio', { name: new RegExp(meal) }).check();
		await check(page, 'ordinary-add-meal', d);
		await page.keyboard.press('Escape');
		await open(page, `/foods?q=${nm('ln-g')}`);
		await check(page, 'ordinary-myfoods');
		await open(page, `/foods/${ids[0]}`);
		await check(page, 'ordinary-food-page');
		await open(page, `/meals/${mealId}`);
		await check(page, 'ordinary-meal-page');
	}
});

test('Other places that show long names (recorded only)', async ({ page }) => {
	const food = nm(`ln-o-${FOOD_WORD}`);
	const recipe = nm(`ln-o-${RECIPE_WORD}`);
	const meal = nm(`ln-o-${MEAL_WORD}`);
	await createFood(page, food, 100);
	const recipeId = await createRecipe(page, recipe, 4, [`2 cup qareg${FOOD_WORD}`]);
	await createMeal(page, meal, [{ food, amount: '10', unit: 'g' }]);
	// A long unit and serving name are user-entered names too.
	const unit = 'extraheapingoversizedservingspoonful';
	const unitFood = await createFood(page, nm('ln-o-unit'), 100, [[unit, 33]]);
	const week = WEEKS.longOther;
	await openWeek(page, week);
	await addExistingFood(page, 'Mon lunch', food, '100');
	await addCook(page, 'Mon dinner', recipe, 4, 1);
	const record = async (slug: string, target?: Locator) => {
		const m = await measure(target ?? page.locator('body'));
		console.log(`O ${slug} ${page.viewportSize()!.width} ${JSON.stringify(m)}`);
		if (m.page > 0 || m.scrollers.length || m.offenders.length) await snap(page, slug, target);
	};
	for (const [w, h] of WIDTHS) {
		await page.setViewportSize({ width: w, height: h });
		await openWeek(page, week);
		await record('obs-plan');
		for (const [slug, path] of [
			['obs-recipes', `/recipes?q=${recipe}`],
			['obs-recipe-page', `/recipes/${recipeId}`],
			['obs-grocery', `/grocery?week=${week}`],
			['obs-leftovers', '/leftovers'],
			['obs-nutrition', `/nutrition?week=${week}`],
			['obs-long-unit-food-page', `/foods/${unitFood}`]
		]) {
			await open(page, path);
			await record(slug);
		}
		await open(page, `/nutrition?week=${week}`);
		await page.getByRole('radio', { name: 'Meal', exact: true }).check();
		await page.locator('#log-meal').selectOption({ label: meal });
		await record('obs-quick-log-meal');
		await open(page, `/recipes/${recipeId}`);
		await page.getByRole('button', { name: 'Delete', exact: true }).click();
		await record('obs-recipe-delete', dialog(page));
	}
});
