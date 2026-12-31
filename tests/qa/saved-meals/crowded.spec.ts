// Crowded places: long lists in the Add dialog, amounts beside names on the grocery list, and
// entry text beside the remove button in the week grid. Screenshots are saved to look at.
import type { Locator, Page } from '@playwright/test';
import { fillRow } from '../ai-recipe-import/support';
import { measure } from './layout';
import {
	addCook,
	addLeftover,
	createFood,
	createRecipe,
	dialog,
	entries,
	expect,
	nm,
	open,
	openAdd,
	openWeek,
	post,
	slot,
	test,
	WEEKS
} from './support';

test.setTimeout(900_000);
test.beforeEach(({ page }) => page.setDefaultTimeout(20_000));

const DIR = 'openspec/changes/saved-meals/qa/screenshots-4';
const WIDTHS = [
	[1440, 900],
	[1280, 800],
	[375, 812]
] as const;

const UNIT_WORD = 'extraheapingspoonful';
const LONG = 'Pneumonoultramicroscopicsilicovolcanoconiosisflavouredoatmealporridge';

const DISHES = [
	'Slow roasted tomato and white bean soup',
	'Lemon ricotta pancakes with blueberries',
	'Crispy sesame tofu with garlic broccoli',
	'Weeknight chicken and vegetable curry',
	'Baked oatmeal with apples and pecans',
	'Smoky black bean and sweet potato chili',
	'Mushroom and spinach breakfast quesadillas',
	'Greek yogurt parfait with honey granola',
	'Brown butter sage gnocchi with walnuts',
	'Thai peanut noodle salad with cucumber'
];

const snap = async (page: Page, slug: string, focus?: Locator) => {
	await page.evaluate(() => {
		const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
		for (let n = walker.nextNode(); n; n = walker.nextNode())
			if (n.nodeValue && /\S+@\S+/.test(n.nodeValue))
				n.nodeValue = n.nodeValue.replace(/\S+@\S+/g, 'qa-user@example.test');
	});
	await page.evaluate(() => document.fonts.ready);
	const path = `${DIR}/${slug}-${page.viewportSize()!.width}.png`;
	if (focus) await focus.screenshot({ path, scale: 'css' });
	else await page.screenshot({ path, scale: 'css' });
};

const layoutClean = async (page: Page, slug: string, root: Locator) => {
	await page.evaluate(() => document.fonts.ready);
	const m = await measure(root);
	const w = page.viewportSize()!.width;
	console.log(`M ${slug} ${w} ${JSON.stringify(m)}`);
	expect.soft(m.page, `${slug} ${w}: page scrolls sideways`).toBeLessThanOrEqual(0);
	expect.soft(m.problems, `${slug} ${w}`).toEqual([]);
};

/** Every row of the open tab's list keeps its full height and keeps its text to itself. */
const rowsOf = (d: Locator) =>
	d.locator('[role="tabpanel"] fieldset').evaluate((list) => {
		const rows = [...list.querySelectorAll<HTMLElement>(':scope > label')];
		const boxes = rows.map((r) => r.getBoundingClientRect());
		const problems: string[] = [];
		let slack = Infinity;
		rows.forEach((row, i) => {
			const box = boxes[i];
			if (row.scrollHeight > row.clientHeight + 1)
				problems.push(`row ${i} squashed: ${row.scrollHeight}>${row.clientHeight}`);
			if (i && box.top < boxes[i - 1].bottom - 0.5) problems.push(`row ${i} overlaps ${i - 1}`);
			const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
			for (let n = walker.nextNode(); n; n = walker.nextNode()) {
				if (!n.nodeValue!.trim()) continue;
				const range = document.createRange();
				range.selectNodeContents(n);
				for (const r of range.getClientRects()) {
					if (r.width < 1) continue;
					// The line box of a glyph may reach a pixel past its row.
					const spill = Math.max(box.top - r.top, r.bottom - box.bottom);
					slack = Math.min(slack, -spill);
					if (spill > 1) problems.push(`row ${i} text ${Math.round(spill)}px outside its row`);
				}
			}
		});
		return {
			rows: rows.length,
			min: Math.round(Math.min(...boxes.map((b) => b.height))),
			max: Math.round(Math.max(...boxes.map((b) => b.height))),
			scroll: list.scrollHeight,
			client: list.clientHeight,
			overflowY: getComputedStyle(list).overflowY,
			textInsetPx: Math.round(slack),
			problems: problems.slice(0, 6)
		};
	});

/** How many px of a row lie below the bottom edge of its list. */
const hiddenBelow = (row: Locator) =>
	row.evaluate((r) =>
		Math.round(r.getBoundingClientRect().bottom - r.parentElement!.getBoundingClientRect().bottom)
	);

/**
 * Checks the open tab's list at the top, scrolls to its end with the mouse wheel and picks the
 * last row by clicking it.
 */
const longList = async (page: Page, slug: string, min: number, scrolls = true) => {
	const d = dialog(page);
	const list = d.locator('[role="tabpanel"] fieldset');
	const rows = list.locator(':scope > label');
	await expect.poll(() => rows.count()).toBeGreaterThanOrEqual(min);
	await page.waitForTimeout(500);
	const w = page.viewportSize()!.width;
	const m = await rowsOf(d);
	console.log(`R ${slug} ${w} ${JSON.stringify(m)}`);
	expect.soft(m.problems, `${slug} ${w}`).toEqual([]);
	if (scrolls) {
		expect.soft(m.overflowY, `${slug} ${w}: list scrolls`).toBe('auto');
		expect.soft(m.scroll, `${slug} ${w}: list has more to show`).toBeGreaterThan(m.client + 20);
	}
	await list.scrollIntoViewIfNeeded();
	await layoutClean(page, `${slug}-top`, d);
	await snap(page, `${slug}-top`);
	const box = (await (scrolls ? list : d).boundingBox())!;
	await page.mouse.move(box.x + box.width / 2, box.y + Math.min(box.height, 300) / 2);
	await page.mouse.wheel(0, 30_000);
	await page.waitForTimeout(600);
	const last = rows.last();
	await expect.soft(last, `${slug} ${w}: last row reached`).toBeInViewport();
	if (scrolls)
		expect
			.soft(await hiddenBelow(last), `${slug} ${w}: end of the last row`)
			.toBeLessThanOrEqual(1);
	await layoutClean(page, `${slug}-end`, d);
	await last.click();
	await expect(last.getByRole('radio')).toBeChecked();
	await snap(page, `${slug}-end`);
};

const tab = (page: Page, name: string) => dialog(page).getByRole('tab', { name }).click();

const saveMeal = async (page: Page, name: string, ids: string[]) => {
	const res = await post(page, '/meals/new?/save', [
		['name', name],
		...ids.flatMap((id): [string, string][] => [
			['itemKind', 'food'],
			['itemRef', id],
			['itemAmount', '100'],
			['itemUnit', 'g']
		])
	]);
	expect(res.body).not.toContain('"failure"');
};

test('Add dialog: long lists of ordinary names, two-item meals and very long words', async ({
	page
}) => {
	const foodIds: string[] = [];
	for (const variant of ['co', 'cw'])
		for (let i = 0; i < 10; i++) {
			const tail = variant === 'co' ? ` ${DISHES[i]}` : `-${LONG}`;
			foodIds.push(await createFood(page, nm(`${variant}${i}${tail}`), 100 + i));
			await createRecipe(page, nm(`${variant}${i}${tail}`), 4);
		}
	for (let i = 0; i < 10; i++) {
		await saveMeal(page, nm(`co${i} Weekday breakfast number ${i}`), [
			foodIds[i],
			foodIds[(i + 1) % 10]
		]);
		await saveMeal(page, nm(`cw${i}-${LONG}`), [foodIds[10 + i], foodIds[10 + ((i + 1) % 10)]]);
	}
	for (const [w, h] of WIDTHS) {
		await page.setViewportSize({ width: w, height: h });
		for (const [variant, q] of [
			['ordinary', nm('co')],
			['unbroken', nm('cw')]
		]) {
			await openWeek(page, WEEKS.crAdd);
			await openAdd(page, 'Wed dinner');
			const d = dialog(page);
			await d.getByLabel('Search recipes').fill(q);
			await longList(page, `list-recipe-${variant}`, 9);
			await tab(page, 'Meal');
			await d.getByLabel('Search meals').fill(q);
			await longList(page, `list-meal-${variant}`, 9);
			await tab(page, 'Food');
			await d.getByLabel('Search foods').fill(q);
			await longList(page, `list-food-${variant}`, 9);
			await page.keyboard.press('Escape');
		}
		await openWeek(page, WEEKS.crAdd);
		await openAdd(page, 'Wed dinner');
		await tab(page, 'Food');
		await dialog(page).getByLabel('Search foods').fill('chicken breast');
		await longList(page, 'list-food-shared', 9);
		await page.keyboard.press('Escape');
	}
	await openWeek(page, WEEKS.crAdd);
	await expect(page.getByTestId('plan-entry')).toHaveCount(0);
});

test('Add dialog: a long leftover list', async ({ page }) => {
	const titles = Array.from({ length: 10 }, (_, i) =>
		nm(i < 5 ? `cf${i} ${DISHES[i]}` : `cf${i}-${LONG}`)
	);
	for (const t of titles) await createRecipe(page, t, 6);
	await openWeek(page, WEEKS.crLeft);
	for (const [i, t] of titles.entries())
		await addCook(page, `${i < 5 ? 'Mon' : 'Tue'} dinner`, t, 6, 1);
	for (const [w, h] of WIDTHS) {
		await page.setViewportSize({ width: w, height: h });
		await openWeek(page, WEEKS.crLeft);
		await openAdd(page, 'Wed lunch');
		await tab(page, 'Leftover');
		await longList(page, 'list-leftover', 10, false);
		const button = dialog(page).getByRole('button', { name: 'Add leftover' });
		await button.scrollIntoViewIfNeeded();
		await expect(button).toBeInViewport({ ratio: 0.99 });
		await page.keyboard.press('Escape');
	}
});

test('Add dialog: keyboard reaches the last row of a long list', async ({ page }) => {
	const titles = Array.from({ length: 9 }, (_, i) => nm(`ck${i} ${DISHES[i]}`));
	for (const t of titles) await createRecipe(page, t, 4);
	for (const [w, h] of WIDTHS) {
		await page.setViewportSize({ width: w, height: h });
		await openWeek(page, WEEKS.crKeys);
		await slot(page, 'Mon dinner').getByRole('button', { name: 'Add to Mon dinner' }).focus();
		await page.keyboard.press('Enter');
		const d = dialog(page);
		await d.getByLabel('Search recipes').focus();
		await page.keyboard.type(nm('ck'));
		await expect(d.getByRole('radio')).toHaveCount(9);
		await page.keyboard.press('Tab');
		await page.keyboard.press('Space');
		await page.keyboard.press('ArrowUp');
		const last = d.locator('fieldset > label').last();
		await expect(last.getByRole('radio')).toBeChecked();
		await expect(last.getByRole('radio')).toBeInViewport({ ratio: 0.99 });
		const hidden = await hiddenBelow(last);
		console.log(`K ${w} px of the last row below the list after ArrowUp: ${hidden}`);
		expect(hidden).toBeLessThanOrEqual(2);
		await snap(page, 'list-keyboard-last');
		await page.keyboard.press('Enter');
		await expect(d).toHaveCount(0);
		await expect(entries(page, 'Mon dinner')).toHaveCount(1);
		await page
			.getByRole('button', { name: /^Remove .*, Mon dinner$/ })
			.filter({ visible: true })
			.click();
		await expect(entries(page, 'Mon dinner')).toHaveCount(0);
	}
});

/** Where each grocery amount sits and whether any ordinary word of its row was split. */
const groceryRows = (page: Page) =>
	page.getByTestId('grocery-item').evaluateAll((items) =>
		items.map((li) => {
			const wrap = li.querySelector('button[aria-pressed] > span:nth-of-type(2)')!;
			const column = wrap.firstElementChild!;
			const name = column.firstElementChild!;
			const amount = wrap.querySelector(':scope > span.ml-auto');
			const split: string[] = [];
			const node = [...name.childNodes].find((n) => n.nodeType === 3 && n.nodeValue!.trim())!;
			for (const m of node.nodeValue!.matchAll(/[^\s-]+/g)) {
				if (m[0].length > 20) continue;
				const range = document.createRange();
				range.setStart(node, m.index);
				range.setEnd(node, m.index + m[0].length);
				if (range.getClientRects().length > 1) split.push(m[0]);
			}
			const c = column.getBoundingClientRect();
			const a = amount?.getBoundingClientRect();
			return {
				name: name.textContent!.trim().slice(0, 34),
				amount: amount?.textContent?.trim() ?? '',
				place: !a ? 'none' : a.top >= c.bottom - 1 ? 'below' : 'beside',
				column: Math.round(c.width),
				split,
				ticked: li.querySelector('button[aria-pressed]')!.getAttribute('aria-pressed'),
				more: li.textContent!.includes('More needed')
			};
		})
	);

test('Grocery: ordinary words stay whole beside and above their amounts', async ({ page }) => {
	const lines: [string, string, string][] = [
		// Short amounts.
		['3', '', 'Strawberries'],
		['2', 'cup', 'Worcestershire'],
		['3', '', 'Pomegranates'],
		['2', 'cup', 'Milk'],
		// A 20 character unit.
		['1234.5', UNIT_WORD, 'Worcestershire sauce'],
		['2', UNIT_WORD, 'Pomegranates arils'],
		// Several units added together.
		['2', 'cup', 'Strawberries frozen'],
		['3', 'punnets', 'Strawberries frozen'],
		['4', UNIT_WORD, 'Strawberries frozen'],
		['1', 'cup', 'Milk whole'],
		['12', 'cartons', 'Milk whole'],
		['5', 'bottles', 'Milk whole'],
		// Very long unbroken names.
		['3', '', `qareg${LONG}`],
		['2', UNIT_WORD, `qawide${LONG}`]
	];
	const recipe = nm('cs-Grocery words');
	await open(page, '/recipes/new');
	await page.getByLabel('Title').fill(recipe);
	await page.getByLabel('Servings').fill('4');
	for (const [i, [amount, unit, name]] of lines.entries())
		await fillRow(page, i + 1, { amount, unit, name });
	await page.getByRole('button', { name: 'Save recipe' }).click();
	await expect(page.getByRole('heading', { name: recipe })).toBeVisible();
	const week = WEEKS.crGrocery;
	await openWeek(page, week);
	await addCook(page, 'Mon dinner', recipe, 4, 4);
	await open(page, `/grocery?week=${week}`);
	const extras = [
		`2 cup ${nm('cs')} Strawberries Worcestershire Pomegranates Milk`,
		`1234.5 ${UNIT_WORD} ${nm('cs')}-Milk`,
		`${nm('cs')}-${LONG}`
	];
	const items = page.getByTestId('grocery-item');
	for (const [i, text] of extras.entries()) {
		await page.getByLabel('Add an item').fill(text);
		await page.getByRole('button', { name: 'Add', exact: true }).click();
		await expect(items).toHaveCount(11 + i);
	}
	const buttons = items.locator('button[aria-pressed]');
	const short = ['Strawberries', 'Worcestershire', 'Pomegranates', 'Milk'];
	const state = async (slug: string) => {
		for (const [w, h] of WIDTHS) {
			await page.setViewportSize({ width: w, height: h });
			await open(page, `/grocery?week=${week}`);
			await layoutClean(page, `grocery-words-${slug}`, page.locator('body'));
			const rows = await groceryRows(page);
			console.log(`Q ${slug} ${w} ${JSON.stringify(rows)}`);
			for (const r of rows) {
				expect.soft(r.split, `${slug} ${w}: words split in ${r.name}`).toEqual([]);
				if (short.includes(r.name))
					expect.soft(r.place, `${slug} ${w}: short amount of ${r.name}`).toBe('beside');
			}
			await snap(page, `grocery-words-${slug}`, page.locator('body'));
		}
		await page.setViewportSize({ width: 1440, height: 900 });
		await open(page, `/grocery?week=${week}`);
	};
	const setAll = async (to: 'true' | 'false') => {
		for (let i = 0; i < (await buttons.count()); i++) {
			const b = buttons.nth(i);
			if ((await b.getAttribute('aria-pressed')) !== to) await b.click();
			await expect(b).toHaveAttribute('aria-pressed', to);
		}
	};
	await state('plain');
	await setAll('true');
	await expect(page.getByTestId('grocery-progress')).toContainText('13 of 13');
	await state('ticked');
	await openWeek(page, week);
	await addCook(page, 'Tue dinner', recipe, 4, 4);
	await open(page, `/grocery?week=${week}`);
	await expect(page.getByText('More needed since you ticked it')).toHaveCount(10);
	await state('more');
	// Leave no ticks behind, then remove the extra items.
	await setAll('true');
	await setAll('false');
	for (let left = extras.length; left > 0; left--) {
		const mine = items.filter({ hasText: nm('cs') }).filter({ hasNotText: 'Grocery words' });
		await expect(mine).toHaveCount(left);
		await mine
			.first()
			.getByRole('button', { name: /^More for / })
			.click();
		await page
			.locator('[popover]:popover-open')
			.getByRole('button', { name: 'Delete item' })
			.click();
		await expect(mine).toHaveCount(left - 1);
	}
});

const SHARED = [
	'Pomegranates, raw',
	'Strawberries, raw',
	'Cauliflower, raw',
	'Blueberries, raw',
	'Mushrooms, white, raw'
];

/** Puts other words on screen in place of an entry's title, keeping the space for the button. */
const retitle = (entry: Locator, words: string) =>
	entry
		.locator(':scope > button > span.leading-tight')
		.first()
		.evaluate((title, words) => {
			for (const child of [...title.childNodes])
				if (!(child instanceof HTMLElement && child.classList.contains('float-right')))
					child.remove();
			const span = document.createElement('span');
			span.textContent = words;
			title.append(span);
		}, words);

const gridEntries = (root: Locator) =>
	root.getByTestId('plan-entry').evaluateAll((all) =>
		all
			.filter((e) => e.checkVisibility())
			.map((entry) => {
				const box = entry.getBoundingClientRect();
				const x = entry.querySelector('form button')!.getBoundingClientRect();
				const problems: string[] = [];
				const walker = document.createTreeWalker(
					entry.querySelector(':scope > button')!,
					NodeFilter.SHOW_TEXT
				);
				for (let n = walker.nextNode(); n; n = walker.nextNode()) {
					for (const m of n.nodeValue!.matchAll(/\S+/g)) {
						const range = document.createRange();
						range.setStart(n, m.index);
						range.setEnd(n, m.index + m[0].length);
						const rects = [...range.getClientRects()].filter((r) => r.width > 0);
						if (m[0].length <= 16 && new Set(rects.map((r) => Math.round(r.top))).size > 1)
							problems.push(`split ${m[0]}`);
						for (const r of rects) {
							if (r.left < box.left - 0.5 || r.right > box.right + 0.5)
								problems.push(`outside ${m[0].slice(0, 20)} by ${Math.round(r.right - box.right)}`);
							const w = Math.min(r.right, x.right) - Math.max(r.left, x.left);
							const h = Math.min(r.bottom, x.bottom) - Math.max(r.top, x.top);
							if (w > 0.5 && h > 2)
								problems.push(`under × ${m[0].slice(0, 20)} ${Math.round(w)}x${Math.round(h)}`);
						}
					}
				}
				return {
					kind: (entry as HTMLElement).dataset.kind,
					text: entry
						.querySelector(':scope > button')!
						.textContent!.trim()
						.replace(/\s+/g, ' ')
						.slice(0, 60),
					width: Math.round(box.width),
					x: `${Math.round(x.width)}x${Math.round(x.height)}`,
					small: x.width < 24 || x.height < 24,
					problems
				};
			})
	);

test('Week grid: no entry text under the remove button', async ({ page }) => {
	const week = WEEKS.crGrid;
	const cooked = nm('cg-Dinner');
	const thrown = nm('cg-Thrown');
	await createRecipe(page, cooked, 8);
	await createRecipe(page, thrown, 8);
	await openWeek(page, week);
	const places = ['Mon', 'Tue', 'Wed', 'Thu', 'Sun'];
	for (const [i, food] of SHARED.entries()) {
		await openAdd(page, `${places[i]} breakfast`);
		await tab(page, 'Food');
		await dialog(page).getByLabel('Search foods').fill(food);
		await dialog(page).getByRole('radio', { name: food, exact: true }).check();
		await dialog(page).getByLabel('Amount').fill('100');
		await dialog(page).getByRole('button', { name: 'Add food' }).click();
		await expect(dialog(page)).toHaveCount(0);
	}
	await addCook(page, 'Mon dinner', cooked, 8, 1);
	await addLeftover(page, 'Tue lunch', cooked, 1);
	await addLeftover(page, 'Sat lunch', cooked, 1); // past its eat-by (Friday)
	await addCook(page, 'Mon lunch', thrown, 8, 1);
	await addLeftover(page, 'Wed lunch', thrown, 1);
	await open(page, '/leftovers');
	await page.getByRole('button', { name: `Throw out ${thrown}` }).click();
	await dialog(page).getByRole('button', { name: 'Throw out', exact: true }).click();
	await expect(dialog(page)).toHaveCount(0);

	// [slot, words shown in place of the entry's title]
	const swaps = [
		['Mon dinner', 'Worcestershire sauce'],
		['Mon lunch', 'Quesadillas'],
		['Tue lunch', 'Cheeseburgers'],
		['Sat lunch', 'Worcestershire sauce'],
		['Wed lunch', 'Cauliflower']
	];
	for (const [w, h] of WIDTHS) {
		await page.setViewportSize({ width: w, height: h });
		for (const pass of ['real', 'words', 'words2']) {
			await openWeek(page, week);
			if (pass !== 'real')
				for (const [i, [where, words]] of swaps.entries())
					await retitle(
						entries(page, where).first(),
						pass === 'words' ? words : swaps[(i + 2) % swaps.length][1]
					);
			const root =
				w >= 768 ? page.getByRole('region', { name: 'Week grid' }) : page.locator('main');
			await expect(root.getByTestId('plan-entry').filter({ visible: true })).toHaveCount(10);
			await page.evaluate(() => document.fonts.ready);
			const found = await gridEntries(root);
			console.log(`E ${pass} ${w} ${JSON.stringify(found)}`);
			for (const e of found) {
				expect.soft(e.problems, `${pass} ${w}: ${e.text}`).toEqual([]);
				expect.soft(e.small, `${pass} ${w}: × ${e.x} of ${e.text}`).toBe(false);
			}
			await expect(root.getByText(/Past eat-by/).filter({ visible: true })).toHaveCount(1);
			await expect(root.getByText('Thrown out').filter({ visible: true })).toHaveCount(1);
			// The day list is one long page on a phone: a picture per day card keeps them readable.
			if (w < 768)
				for (const day of ['Mon', 'Tue', 'Wed', 'Thu', 'Sat', 'Sun'])
					await snap(
						page,
						`grid-${pass}-${day.toLowerCase()}`,
						page.locator('section[aria-labelledby^="day-"]').filter({
							has: page.getByRole('heading', { name: new RegExp(`^${day} `) })
						})
					);
			else await snap(page, `grid-${pass}`, root);
			if (w === 1280) {
				await root.evaluate((e) => (e.scrollLeft = e.scrollWidth));
				await snap(page, `grid-${pass}-sunday`, root);
			}
		}
	}

	// The × of each kind of entry works, at every width.
	const removals = [
		['Mon breakfast', 'Tue lunch', 'Mon dinner'],
		['Tue breakfast', 'Sat lunch', 'Mon lunch'],
		['Wed breakfast', 'Wed lunch', 'Thu breakfast']
	];
	for (const [i, [w, h]] of WIDTHS.entries()) {
		await page.setViewportSize({ width: w, height: h });
		await openWeek(page, week);
		for (const where of removals[i]) {
			const before = await entries(page, where).count();
			if (!before) continue; // already gone with its cook
			await entries(page, where)
				.first()
				.getByRole('button', { name: /^Remove / })
				.click();
			const confirm = dialog(page).getByRole('button', { name: 'Remove cook and leftovers' });
			await expect
				.poll(async () => (await confirm.count()) || before - (await entries(page, where).count()))
				.toBeGreaterThan(0);
			if (await confirm.count()) await confirm.click();
			await expect(entries(page, where)).toHaveCount(before - 1);
		}
	}
	await page.setViewportSize({ width: 1440, height: 900 });
	await openWeek(page, week);
	const sun = entries(page, 'Sun breakfast');
	await sun.getByRole('button', { name: /^Remove / }).click();
	await expect(sun).toHaveCount(0);
	await expect(page.getByTestId('plan-entry')).toHaveCount(0);
});
