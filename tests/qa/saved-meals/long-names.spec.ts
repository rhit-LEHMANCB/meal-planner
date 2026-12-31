// Very long unbroken words in user-entered names must wrap inside their box on every page: no
// sideways page scroll, nothing outside its card or dialog, nothing covering other text or
// controls. Ordinary names must still stay whole. Layout is measured (see layout.ts), and
// screenshots are saved to look at.
import type { Locator, Page } from '@playwright/test';
import { fillRow } from '../ai-recipe-import/support';
import { measure } from './layout';
import {
	addCook,
	addExistingFood,
	addLeftover,
	createFood,
	createMeal,
	createRecipe,
	dialog,
	entries,
	expect,
	logFood,
	logMeal,
	slot,
	nm,
	open,
	openAdd,
	openWeek,
	test,
	WEEKS
} from './support';

test.setTimeout(420_000);
test.beforeEach(({ page }) => page.setDefaultTimeout(20_000));

const DIR = 'openspec/changes/saved-meals/qa/screenshots-4';
const WIDTHS = [
	[1440, 900],
	[1280, 800],
	[375, 812]
] as const;

const FOOD_WORD =
	'Pneumonoultramicroscopicsilicovolcanoconiosisflavouredoatmealporridgewithcinnamon';
const RECIPE_WORD =
	'Llanfairpwllgwyngyllgogerychwyrndrobwllllantysiliogogogochbreakfastcasserolebakedslowly';
const MEAL_WORD =
	'Supercalifragilisticexpialidocioussundaybrunchplatterwitheverythingfromthefarmersmarketstall';
const NO_MATCH = 'Zzqxvbnmwk'.repeat(7);

/** A unit name that is one long word. Unit names are limited to 20 characters. */
const UNIT_WORD = 'extraheapingspoonful';

/** Screenshot of `focus` (all of it), or of the viewport, with email addresses replaced. */
const snap = async (page: Page, slug: string, focus?: Locator) => {
	await page.evaluate(() => {
		const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
		for (let n = walker.nextNode(); n; n = walker.nextNode())
			if (n.nodeValue && /\S+@\S+/.test(n.nodeValue))
				n.nodeValue = n.nodeValue.replace(/\S+@\S+/g, 'qa-user@example.test');
	});
	const path = `${DIR}/${slug}-${page.viewportSize()!.width}.png`;
	if (focus) await focus.screenshot({ path, scale: 'css' });
	else await page.screenshot({ path, scale: 'css' });
};

/**
 * Measures the whole page (or an open dialog or popover), saves a screenshot and records, without
 * stopping, anything that sticks out, covers something or is broken. The page behind a dialog must
 * not scroll sideways either.
 */
const check = async (page: Page, slug: string, target?: Locator, shotOf = target) => {
	const width = page.viewportSize()!.width;
	const m = await measure(target ?? page.locator('body'));
	console.log(`M ${slug} ${width} ${JSON.stringify(m)}`);
	await snap(page, slug, shotOf);
	expect.soft(m.page, `${slug} ${width}: page scrolls sideways`).toBeLessThanOrEqual(0);
	expect.soft(m.problems, `${slug} ${width}`).toEqual([]);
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

test('The layout check flags broken layouts and passes sound ones', async ({ page }) => {
	const word = 'W'.repeat(80);
	const run = async (body: string) => {
		await page.setContent(`<body style="margin:0;font:16px sans-serif">${body}</body>`);
		return (await measure(page.locator('body'))).problems.join(' | ');
	};
	// The box fits its card, but its text runs out of it and over the neighbour.
	const row = (wrap: string) =>
		`<div style="display:flex;width:400px;border:1px solid"><div style="width:200px;${wrap}">${word}</div><div style="width:200px">3 free</div></div>`;
	const spill = await run(row(''));
	expect(spill).toContain('past div');
	expect(spill).toContain('covers:');
	expect(await run(row('overflow-wrap:anywhere'))).toBe('');
	expect(
		await run(
			'<div style="position:relative;width:300px">Some name<button style="position:absolute;left:0;top:0">Delete</button></div>'
		)
	).toContain('covers:');
	expect(await run('<div style="width:40px;overflow-wrap:anywhere">Strawberries</div>')).toContain(
		'broken in two'
	);
	expect(await run('<div style="width:100px;overflow:hidden">' + word + '</div>')).toContain(
		'sideways'
	);

	// And on a real page: with wrapping switched off, the same long names are flagged.
	const recipe = nm(`ln-t-${RECIPE_WORD}`);
	await createRecipe(page, recipe, 4);
	for (const [w, h] of WIDTHS) {
		await page.setViewportSize({ width: w, height: h });
		await open(page, `/recipes?q=${recipe}`);
		expect((await measure(page.locator('body'))).problems, `sound at ${w}`).toEqual([]);
		await page.addStyleTag({
			content: '* { overflow-wrap: normal !important; word-break: normal !important; }'
		});
		const broken = await measure(page.locator('body'));
		console.log(`BROKEN ${w} ${JSON.stringify(broken)}`);
		expect(broken.problems.length + broken.page, `flagged at ${w}`).toBeGreaterThan(0);
		await snap(page, 'checker-broken-on-purpose');
	}
});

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
		await dialog(page).getByRole('button', { name: 'Save meal' }).click();
		await expect(dialog(page).getByLabel('Name')).toHaveAttribute('aria-invalid', 'true');
		await check(page, 'save-as-meal-error', dialog(page));
		await dialog(page).getByLabel('Name').fill(name);
		await check(page, 'save-as-meal-dialog', dialog(page));
		await dialog(page).getByRole('button', { name: 'Save meal' }).click();
		const notice = page.getByRole('status').filter({ hasText: 'Saved' });
		await expect(notice).toContainText(name);
		await notice.scrollIntoViewIfNeeded();
		await check(page, 'saved-notice', undefined, notice);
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
	const words = ['Strawberries', 'Cauliflower', 'Blueberries', 'Pomegranates', 'Worcestershire'];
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
	const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Sun'];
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
		await check(page, 'ordinary-grid', undefined, grid);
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
		for (const [slug, path] of [
			['ordinary-plan', `/plan?week=${WEEKS.longGrid}`],
			['ordinary-recipes', `/recipes?q=${nm('ln-g')}`],
			['ordinary-grocery', `/grocery?week=${WEEKS.longGrid}`],
			['ordinary-leftovers', '/leftovers'],
			['ordinary-nutrition', `/nutrition?week=${WEEKS.longGrid}`]
		]) {
			await open(page, path);
			await check(page, slug);
		}
	}
});

/** A recipe with a long unit, ingredient, step and source link. Returns its id. */
const createLongRecipe = async (page: Page, title: string) => {
	await open(page, '/recipes/new');
	await page.getByLabel('Title').fill(title);
	await page.getByLabel('Servings').fill('4');
	await page
		.getByLabel('Source link (optional)')
		.fill(`https://${'longhostname'.repeat(5)}.example.com/${FOOD_WORD}`);
	await fillRow(page, 1, { amount: '2', unit: UNIT_WORD, name: `qareg${FOOD_WORD}` });
	await page.getByLabel('Steps').fill(`Stir the ${MEAL_WORD} well.\n${RECIPE_WORD}`);
	await page.getByRole('button', { name: 'Save recipe' }).click();
	await expect(page.getByRole('heading', { name: title })).toBeVisible();
	return new URL(page.url()).pathname.split('/').pop()!;
};

const section = (page: Page, titleId: string) =>
	page.locator(`section[aria-labelledby="${titleId}"]`);

/** Each element is scrolled to and must be wholly on screen. */
const onScreen = async (what: Locator, slug: string) => {
	expect.soft(await what.count(), `${slug}: present`).toBeGreaterThan(0);
	for (const one of await what.filter({ visible: true }).all()) {
		await one.scrollIntoViewIfNeeded();
		// (Not 1: fractional pixel positions report 0.98 for a fully shown line.)
		await expect.soft(one, slug).toBeInViewport({ ratio: 0.95 });
	}
};

test('Weekly plan: grid, day list, shelf, fridge, confirmations and save dialog', async ({
	page
}) => {
	const food = nm(`ln-w-${FOOD_WORD}`);
	const unitFood = nm('ln-w-spoon');
	const recipe = nm(`ln-w-${RECIPE_WORD}`);
	await createFood(page, food, 900);
	await createFood(page, unitFood, 100, [[UNIT_WORD, 33]]);
	await createRecipe(page, recipe, 4);
	const week = WEEKS.longOther;
	await openWeek(page, week);
	await addExistingFood(page, 'Mon lunch', food, '1234.5');
	await addExistingFood(page, 'Mon snack', unitFood, '2', UNIT_WORD);
	await addCook(page, 'Mon dinner', recipe, 6, 1);
	await addLeftover(page, 'Tue lunch', recipe, 2);
	for (const [w, h] of WIDTHS) {
		await page.setViewportSize({ width: w, height: h });
		await openWeek(page, week);
		await expect(slot(page, 'Mon snack')).toContainText(UNIT_WORD);
		const view =
			w >= 768
				? page.getByRole('region', { name: 'Week grid' })
				: page.locator('section[aria-labelledby^="day-"]').first();
		await check(page, 'plan', undefined, view);
		const fridge = section(page, 'fridge-title');
		await snap(page, 'plan-fridge', fridge);
		const row = fridge.locator('li').filter({ hasText: recipe });
		await onScreen(row.getByText('3 free', { exact: true }), 'fridge free count');
		await onScreen(row.getByText('2 planned', { exact: true }), 'fridge planned count');
		if (w >= 768) {
			await expect(page.getByTestId('shelf-recipe').filter({ hasText: recipe })).toBeVisible();
			// Only the top of the shelf: with many recipes it is several screens long.
			await section(page, 'shelf-title').scrollIntoViewIfNeeded();
			await snap(page, 'plan-shelf');
		}

		await page
			.getByRole('button', { name: `Remove ${recipe}, Mon dinner` })
			.filter({ visible: true })
			.click();
		await expect(dialog(page)).toContainText('will be removed too');
		await onScreen(dialog(page).getByRole('button'), 'remove cook buttons');
		await check(page, 'plan-remove-cook', dialog(page));
		await dialog(page).getByRole('button', { name: 'Keep' }).click();
		await expect(dialog(page)).toHaveCount(0);

		await page
			.getByRole('button', { name: 'Save Mon lunch as a meal' })
			.filter({ visible: true })
			.click();
		await dialog(page).getByLabel('Name').fill(nm(MEAL_WORD));
		await onScreen(dialog(page).getByRole('button'), 'save dialog buttons');
		await check(page, 'plan-save-as-meal', dialog(page));
		await page.keyboard.press('Escape');

		await openAdd(page, 'Wed snack');
		await dialog(page).getByRole('tab', { name: 'Food' }).click();
		await dialog(page).getByLabel('Search foods').fill(unitFood);
		await dialog(page)
			.getByRole('radio', { name: new RegExp(unitFood) })
			.check();
		await dialog(page).getByLabel('Unit').selectOption(UNIT_WORD);
		await dialog(page).getByLabel('Amount').fill('2');
		await check(page, 'add-food-longunit', dialog(page));
		await page.keyboard.press('Escape');
	}
});

test('Nutrition: quick log in every mode, logged entries and deleting one', async ({ page }) => {
	const food = nm(`ln-u-${FOOD_WORD}`);
	const unitFood = nm(`ln-u-spoon-${FOOD_WORD}`);
	const recipe = nm(`ln-u-${RECIPE_WORD}`);
	const meal = nm(`ln-u-${MEAL_WORD}`);
	await createFood(page, food, 900);
	await createFood(page, unitFood, 100, [[UNIT_WORD, 33]]);
	await createRecipe(page, recipe, 4);
	await createMeal(page, meal, [{ food, amount: '10', unit: 'g' }]);
	const week = WEEKS.longNutrition;
	await logFood(page, week, week, unitFood, '2', UNIT_WORD);
	await logMeal(page, week, week, meal);
	await open(page, `/nutrition?week=${week}`);
	await page.getByRole('radio', { name: 'Recipe', exact: true }).check();
	await page.locator('#log-recipe').selectOption({ label: recipe });
	await page.locator('#log-slot').selectOption({ label: 'Breakfast' });
	await page.getByRole('button', { name: 'Log it' }).click();
	await expect(page.getByText('Logged.', { exact: true })).toBeVisible();

	for (const [w, h] of WIDTHS) {
		await page.setViewportSize({ width: w, height: h });
		await open(page, `/nutrition?week=${week}`);
		const card = section(page, 'log-title');
		const logged = section(page, 'logged-title');
		await onScreen(logged.getByRole('button', { name: /^Delete / }), 'log delete buttons');
		await check(page, 'nutrition-logged', undefined, logged);

		await page.locator('#log-food-search').fill(nm('ln-u-'));
		await card.getByRole('button', { name: 'Search', exact: true }).click();
		const found = page.getByRole('list', { name: 'Foods found' });
		await expect(found).toContainText(unitFood);
		await check(page, 'nutrition-search', undefined, card);
		await found.getByRole('button', { name: new RegExp(unitFood) }).click();
		await page.locator('#log-unit').selectOption(UNIT_WORD);
		await page.locator('#log-amount').fill('2');
		await expect(page.getByTestId('log-picked')).toContainText(unitFood);
		await onScreen(card.getByRole('button', { name: 'Log it' }), 'log button');
		await check(page, 'nutrition-picked', undefined, card);

		await page.getByRole('button', { name: 'New food' }).click();
		await check(page, 'nutrition-new-food-dialog', dialog(page));
		await dialog(page).getByRole('button', { name: 'Cancel' }).click();

		await page.locator('#log-food-search').fill(NO_MATCH);
		await card.getByRole('button', { name: 'Search', exact: true }).click();
		await expect(card.getByText('No foods match.')).toBeVisible();
		await check(page, 'nutrition-nomatch', undefined, card);

		await page.getByRole('radio', { name: 'Recipe', exact: true }).check();
		await page.locator('#log-recipe').selectOption({ label: recipe });
		await check(page, 'nutrition-recipe', undefined, card);
		await page.getByRole('radio', { name: 'Meal', exact: true }).check();
		await page.locator('#log-meal').selectOption({ label: meal });
		await expect(page.getByTestId('log-meal-items')).toContainText(food);
		await check(page, 'nutrition-meal', undefined, card);
	}

	// Delete one entry at each width; only that one goes.
	const rows = page.locator('li[data-log]');
	for (const [i, [w, h]] of WIDTHS.entries()) {
		await page.setViewportSize({ width: w, height: h });
		await open(page, `/nutrition?week=${week}`);
		await expect(rows).toHaveCount(3 - i);
		await rows
			.first()
			.getByRole('button', { name: /^Delete / })
			.click();
		await expect(rows).toHaveCount(2 - i);
		await check(page, 'nutrition-after-delete', undefined, section(page, 'logged-title'));
	}
});

test('Recipes: list, search, recipe page and delete confirmation', async ({ page }) => {
	const food = nm(`ln-c-${FOOD_WORD}`);
	const recipe = nm(`ln-c-${RECIPE_WORD}`);
	await createFood(page, food, 100);
	const id = await createLongRecipe(page, recipe);
	await createMeal(page, nm(`ln-c-${MEAL_WORD}`), [{ recipe, n: '1' }]);
	await openWeek(page, WEEKS.longOther);
	await addCook(page, 'Fri dinner', recipe, 4, 1);
	for (const [w, h] of WIDTHS) {
		await page.setViewportSize({ width: w, height: h });
		await open(page, '/recipes');
		await check(page, 'recipes');
		await open(page, `/recipes?q=${recipe}`);
		await expect(page.getByRole('link', { name: new RegExp(recipe) })).toBeVisible();
		await check(page, 'recipes-search');
		await open(page, `/recipes?q=${NO_MATCH}`);
		await expect(page.getByRole('heading', { name: /No recipes match/ })).toBeVisible();
		await check(page, 'recipes-nomatch');
		await open(page, `/recipes/${id}`);
		await expect(page.getByRole('region', { name: 'Ingredients' })).toContainText(UNIT_WORD);
		await check(page, 'recipe-page');
		await page.getByRole('button', { name: 'Delete', exact: true }).click();
		await expect(dialog(page)).toContainText('1 saved meal');
		await expect(dialog(page)).toContainText('1 planned meal');
		await onScreen(dialog(page).getByRole('button'), 'recipe delete buttons');
		await check(page, 'recipe-delete', dialog(page));
		await dialog(page).getByRole('button', { name: 'Cancel' }).click();
	}
});

test('Recipe forms: new, edit, the food picker and the import page', async ({ page }) => {
	const food = nm(`ln-f-${FOOD_WORD}`);
	const recipe = nm(`ln-f-${RECIPE_WORD}`);
	await createFood(page, food, 100, [[UNIT_WORD, 33]]);
	const id = await createLongRecipe(page, recipe);
	for (const [w, h] of WIDTHS) {
		await page.setViewportSize({ width: w, height: h });
		for (const [slug, path] of [
			['recipe-new', '/recipes/new'],
			['recipe-edit', `/recipes/${id}/edit`]
		]) {
			await open(page, path);
			if (slug === 'recipe-new') await page.getByLabel('Title').fill(recipe);
			// Row 2 names the food exactly, so it may be suggested.
			await fillRow(page, 2, { amount: '2', unit: UNIT_WORD, name: food });
			await page.locator('li[data-row="2"] input[name="ingredientName"]').blur();
			const row = page.locator('li[data-row="2"]');
			await expect(row.locator('[data-food="suggested"]')).toContainText('Pneumono');
			await check(page, `${slug}-suggested`);
			await row.getByRole('button', { name: 'Match food, row 2' }).click();
			await row.getByLabel('Find a food for row 2').fill(food);
			await row.getByRole('button', { name: 'Search', exact: true }).click();
			const list = row.getByRole('list', { name: 'Foods for row 2' });
			await expect(list).toContainText(food);
			await check(page, `${slug}-picker`, undefined, row);
			await row.getByRole('button', { name: 'New food' }).click();
			await check(page, `${slug}-new-food-dialog`, dialog(page));
			await dialog(page).getByRole('button', { name: 'Cancel' }).click();
			await list.getByRole('button', { name: new RegExp(food) }).click();
			await expect(row.locator('[data-food="linked"]')).toContainText(food);
			await check(page, `${slug}-linked`);
			await row.getByRole('button', { name: 'Change food, row 2' }).click();
			await row.getByLabel('Find a food for row 2').fill(NO_MATCH);
			await row.getByRole('button', { name: 'Search', exact: true }).click();
			await expect(row.getByText('No foods match.')).toBeVisible();
			await check(page, `${slug}-picker-nomatch`, undefined, row);
		}
		// The import page is only looked at: nothing is imported.
		for (const source of ['link', 'text', 'photo']) {
			await open(page, `/recipes/import?source=${source}`);
			if (source === 'link') await page.getByLabel('Recipe link').fill(NO_MATCH);
			await check(page, `recipe-import-${source}`);
		}
	}
});

test('Leftovers: list, throw-out confirmation and finished or thrown out', async ({ page }) => {
	const kept = nm(`ln-l1-${RECIPE_WORD}`);
	const thrown = nm(`ln-l2-${RECIPE_WORD}`);
	const eaten = nm(`ln-l3-${RECIPE_WORD}`);
	for (const r of [kept, thrown, eaten]) await createRecipe(page, r, 4);
	await openWeek(page, WEEKS.longLeft);
	await addCook(page, 'Mon dinner', kept, 6, 1);
	await addLeftover(page, 'Tue lunch', kept, 2);
	await addCook(page, 'Mon lunch', thrown, 4, 1);
	await addCook(page, 'Mon breakfast', eaten, 2, 1);
	await addLeftover(page, 'Tue breakfast', eaten, 1);
	await open(page, '/leftovers');
	await page.getByRole('button', { name: `Throw out ${thrown}` }).click();
	await dialog(page).getByRole('button', { name: 'Throw out', exact: true }).click();
	await expect(section(page, 'gone-h')).toContainText(thrown);
	for (const [w, h] of WIDTHS) {
		await page.setViewportSize({ width: w, height: h });
		await open(page, '/leftovers');
		const batch = page.getByTestId('leftover-batch').filter({ hasText: kept });
		await expect(batch).toContainText('free of 5 spare');
		await onScreen(batch.getByText('free of 5 spare'), 'free count');
		await onScreen(batch.getByRole('button'), 'throw out button');
		await check(page, 'leftovers', undefined, batch);
		await check(page, 'leftovers-gone', undefined, section(page, 'gone-h'));
		await batch.getByRole('button', { name: `Throw out ${kept}` }).click();
		await onScreen(dialog(page).getByRole('button'), 'throw out buttons');
		await check(page, 'leftovers-throw-out', dialog(page));
		await dialog(page).getByRole('button', { name: 'Keep' }).click();
		await expect(dialog(page)).toHaveCount(0);
	}
});

test('Grocery: rows, item menu, ticked state and a long extra item', async ({ page }) => {
	const food = nm(`ln-s-${FOOD_WORD}`);
	const unitFood = nm(`ln-s-spoon`);
	const recipe = nm(`ln-s-${RECIPE_WORD}`);
	const extra = nm(`ln-s-${MEAL_WORD}`);
	const ingredient = `qareg${FOOD_WORD}`;
	await createFood(page, food, 100);
	await createFood(page, unitFood, 100, [[UNIT_WORD, 33]]);
	await createLongRecipe(page, recipe);
	const week = WEEKS.longGrocery;
	await openWeek(page, week);
	await addCook(page, 'Mon dinner', recipe, 4, 1);
	await addExistingFood(page, 'Mon lunch', food, '1234.5');
	await addExistingFood(page, 'Mon snack', unitFood, '2', UNIT_WORD);
	await open(page, `/grocery?week=${week}`);
	await page.getByLabel('Add an item').fill(extra);
	await page.getByRole('button', { name: 'Add', exact: true }).click();
	const items = page.getByTestId('grocery-item');
	await expect(items.filter({ hasText: extra })).toHaveCount(1);
	const names = [ingredient, food, unitFood, extra];
	for (const [w, h] of WIDTHS) {
		await page.setViewportSize({ width: w, height: h });
		await open(page, `/grocery?week=${week}`);
		for (const name of names) await expect(items.filter({ hasText: name })).toHaveCount(1);
		await onScreen(page.getByRole('button', { name: /^More for / }), 'item menu buttons');
		await check(page, 'grocery');
		for (const name of names) {
			const column = items.filter({ hasText: name }).locator('button[aria-pressed] > span').nth(1);
			const width = Math.round((await column.boundingBox())!.width);
			console.log(`W ${w} name column ${width}px: ${name.slice(0, 30)}`);
			expect.soft(width, `${w}: name column of ${name.slice(0, 30)}`).toBeGreaterThanOrEqual(90);
		}
		for (const [i, name] of [ingredient, extra].entries()) {
			await page.getByRole('button', { name: `More for ${name}` }).click();
			const menu = page.locator('[popover]:popover-open');
			await expect(menu).toBeVisible();
			await check(page, `grocery-menu-${i ? 'extra' : 'item'}`, menu);
			await menu.getByRole('button', { name: 'Close' }).click();
			await expect(menu).toHaveCount(0);
		}
		for (const name of names) {
			const tick = items.filter({ hasText: name }).locator('button[aria-pressed]');
			await tick.click();
			await expect(tick).toHaveAttribute('aria-pressed', 'true');
		}
		await expect(page.getByTestId('grocery-progress')).toContainText('4 of 4');
		await check(page, 'grocery-ticked');
		for (const name of names) {
			const tick = items.filter({ hasText: name }).locator('button[aria-pressed]');
			await tick.click();
			await expect(tick).toHaveAttribute('aria-pressed', 'false');
		}
	}
	await page.getByRole('button', { name: `More for ${extra}` }).click();
	await page.locator('[popover]:popover-open').getByRole('button', { name: 'Delete item' }).click();
	await expect(items.filter({ hasText: extra })).toHaveCount(0);
});

test('Behavior with long names: edit, remove, drag from the shelf, log and delete', async ({
	page
}) => {
	const food = nm(`ln-b-${FOOD_WORD}`);
	const recipe = nm(`ln-b-${RECIPE_WORD}`);
	await createFood(page, food, 100);
	await createRecipe(page, recipe, 4);
	const week = WEEKS.longBehave;
	for (const [w, h] of WIDTHS) {
		await page.setViewportSize({ width: w, height: h });
		await openWeek(page, week);
		await addExistingFood(page, 'Mon lunch', food, '100');
		await page
			.getByRole('button', { name: `Edit ${food}, Mon lunch` })
			.filter({ visible: true })
			.click();
		await dialog(page).getByLabel('Amount').fill('150');
		await dialog(page).getByRole('button', { name: 'Save changes' }).click();
		await expect(dialog(page)).toHaveCount(0);
		await expect(entries(page, 'Mon lunch')).toContainText('150 g');
		await page
			.getByRole('button', { name: `Remove ${food}, Mon lunch` })
			.filter({ visible: true })
			.click();
		await expect(entries(page, 'Mon lunch')).toHaveCount(0);
		if (w >= 768) {
			// Shelf and slot must both be on screen: a scroll in mid-drag picks up another recipe.
			await page.setViewportSize({ width: w, height: 12_000 });
			await page
				.getByTestId('shelf-recipe')
				.filter({ hasText: recipe })
				.dragTo(slot(page, 'Tue dinner'));
			await expect(dialog(page).getByRole('heading', { name: 'Add to Tue dinner' })).toBeVisible();
			await expect(dialog(page).getByRole('radio', { name: new RegExp(recipe) })).toBeChecked();
			const listed = await dialog(page)
				.locator('fieldset > label:has(input:checked)')
				.evaluate((row) => {
					const r = row.getBoundingClientRect();
					const list = row.parentElement!.getBoundingClientRect();
					return r.top >= list.top - 1 && r.bottom <= list.bottom + 1;
				});
			console.log(`D ${w} dropped recipe visible in the dialog list: ${listed}`);
			await dialog(page).getByRole('button', { name: 'Add cook' }).click();
			await expect(dialog(page)).toHaveCount(0);
			await expect(entries(page, 'Tue dinner')).toContainText(recipe);
			await page
				.getByRole('button', { name: `Remove ${recipe}, Tue dinner` })
				.filter({ visible: true })
				.click();
			await expect(entries(page, 'Tue dinner')).toHaveCount(0);
			await page.setViewportSize({ width: w, height: h });
		}
		await logFood(page, week, week, food, '50');
		await expect(page.locator('li[data-log]')).toHaveCount(1);
		await page.getByRole('button', { name: `Delete ${food}` }).click();
		await expect(page.locator('li[data-log]')).toHaveCount(0);
	}
});

test('Lists with several long names: each stays in its own card', async ({ page }) => {
	const names = (word: string) => [1, 2, 3].map((i) => nm(`ln-m${i}-${word}`));
	const foods = names(FOOD_WORD);
	const recipes = names(RECIPE_WORD);
	const meals = names(MEAL_WORD);
	for (const f of foods) await createFood(page, f, 100);
	for (const r of recipes) await createRecipe(page, r, 4);
	for (const [i, m] of meals.entries())
		await createMeal(page, m, [{ food: foods[i], amount: '10', unit: 'g' }]);
	await openWeek(page, WEEKS.longEdit);
	for (const [i, r] of recipes.entries())
		await addCook(page, `${['Fri', 'Sat', 'Sun'][i]} dinner`, r, 4, 1);
	for (const [w, h] of WIDTHS) {
		await page.setViewportSize({ width: w, height: h });
		await openWeek(page, WEEKS.longEdit);
		const d = dialog(page);
		await openAdd(page, 'Sun snack');
		await expect(d.getByRole('radio', { name: new RegExp(recipes[2]) })).toBeVisible();
		await check(page, 'several-add-recipe', d);
		await tab(page, 'Leftover');
		await check(page, 'several-add-leftover', d);
		await tab(page, 'Meal');
		await check(page, 'several-add-meal', d);
		await tab(page, 'Food');
		await d.getByLabel('Search foods').fill(nm('ln-m'));
		await expect(d.getByRole('radio', { name: new RegExp(foods[2]) })).toBeVisible();
		await check(page, 'several-add-food', d);
		await page.keyboard.press('Escape');
		await open(page, '/meals/new');
		await page.locator('#meal-food-search').fill(nm('ln-m'));
		await page.getByRole('button', { name: 'Search', exact: true }).click();
		await expect(page.getByRole('list', { name: 'Foods found' })).toContainText(foods[2]);
		await check(page, 'several-meal-search');
	}
});

test('Ordinary names in a long list are not squeezed or covered', async ({ page }) => {
	const dishes = [
		'Slow roasted tomato and white bean soup',
		'Lemon ricotta pancakes with blueberries',
		'Crispy sesame tofu with garlic broccoli',
		'Weeknight chicken and vegetable curry',
		'Baked oatmeal with apples and pecans'
	];
	const toast = nm('lo-Wholegrain toast');
	const eggs = nm('lo-Scrambled eggs');
	await createFood(page, toast, 250);
	await createFood(page, eggs, 150);
	for (const [i, dish] of dishes.entries()) {
		await createRecipe(page, nm(`lo-${dish}`), 4);
		await createMeal(page, nm(`lo-Weekday breakfast ${i + 1}`), [
			{ food: toast, amount: '60', unit: 'g' },
			{ food: eggs, amount: '100', unit: 'g' }
		]);
	}
	for (const [w, h] of WIDTHS) {
		await page.setViewportSize({ width: w, height: h });
		await openWeek(page, WEEKS.longNotice);
		const d = dialog(page);
		await openAdd(page, 'Sun snack');
		await d.getByLabel('Search recipes').fill(nm('lo-'));
		await expect(d.getByRole('radio', { name: new RegExp(dishes[0]) })).toBeVisible();
		await check(page, 'ordinary-list-recipe', d);
		await tab(page, 'Meal');
		await d.getByLabel('Search meals').fill(nm('lo-'));
		await expect(d.getByRole('radio', { name: /lo-Weekday breakfast 1/ })).toBeVisible();
		await check(page, 'ordinary-list-meal', d);
		await page.keyboard.press('Escape');
	}
});

test('Shared foods with one long first word stay clear of the remove button', async ({ page }) => {
	const shared = ['Pomegranates, raw', 'Strawberries, raw'];
	const week = WEEKS.longShared;
	const days = ['Mon', 'Tue'];
	await openWeek(page, week);
	for (const [i, food] of shared.entries()) {
		await openAdd(page, `${days[i]} breakfast`);
		await tab(page, 'Food');
		await dialog(page).getByLabel('Search foods').fill(food);
		await dialog(page).getByRole('radio', { name: food }).first().check();
		await dialog(page).getByLabel('Amount').fill('100');
		await dialog(page).getByRole('button', { name: 'Add food' }).click();
		await expect(dialog(page)).toHaveCount(0);
	}
	for (const [w, h] of WIDTHS) {
		await page.setViewportSize({ width: w, height: h });
		await openWeek(page, week);
		if (w >= 768)
			await check(
				page,
				'shared-food-grid',
				undefined,
				page.getByRole('region', { name: 'Week grid' })
			);
		else await check(page, 'shared-food-grid');
		for (const word of ['Pomegranates', 'Strawberries']) {
			const lines = await linesOf(page.locator('main'), word);
			expect.soft(lines, `${word} on one line at ${w}`).toEqual(lines.map(() => 1));
		}
	}
	// These entries hold shared foods, so the cleanup by name would not find them.
	await page.setViewportSize({ width: 1440, height: 900 });
	await openWeek(page, week);
	for (const [i, food] of shared.entries()) {
		await page
			.getByRole('button', { name: `Remove ${food}, ${days[i]} breakfast` })
			.filter({ visible: true })
			.click();
		await expect(entries(page, `${days[i]} breakfast`)).toHaveCount(0);
	}
});
