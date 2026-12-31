import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import FoodsPage from './foods/+page.svelte';
import FoodPage from './foods/[id]/+page.svelte';
import MealsPage from './meals/+page.svelte';
import MealPage from './meals/[id]/+page.svelte';
import GroceryPage from './grocery/+page.svelte';
import LeftoversPage from './leftovers/+page.svelte';
import NutritionPage from './nutrition/+page.svelte';
import PlanPage from './plan/+page.svelte';
import RecipesPage from './recipes/+page.svelte';
import RecipePage from './recipes/[id]/+page.svelte';
import ImportPage from './recipes/import/+page.svelte';
import IngredientRows from '$lib/components/IngredientRows.svelte';
import { buildGroceryView } from '$lib/domain/grocery-view';
import { DEFAULT_GOALS, ZERO_MACROS } from '$lib/domain/nutrition';
import { buildNutritionView } from '$lib/domain/nutrition-view';
import { weekDays } from '$lib/domain/plan';
// Widths depend on the app's Tailwind CSS.
import './layout.css';

// Outside a running app SvelteKit cannot decode an action's reply. This refuses like the plan
// does: a cook with planned leftovers asks for confirmation, and a slot names the food in its way.
vi.mock('$app/forms', () => ({
	enhance: (form: HTMLFormElement, submit?: () => (o: unknown) => Promise<void>) => {
		form.addEventListener('submit', async (event) => {
			event.preventDefault();
			const draws = [{ entryId: 'l1', date: '2030-02-05', slot: 'lunch', servings: 1 }];
			await submit?.()({
				result: { type: 'failure', data: { draws, errors: { form: long } } },
				update: async () => {}
			});
		});
	}
}));

const long = `Avery${'very'.repeat(20)}longname`;
const food = {
	id: 'f',
	name: long,
	own: true,
	brand: null,
	kcalPer100g: 100,
	proteinPer100g: 1,
	carbsPer100g: 1,
	fatPer100g: 1,
	extras: {},
	servingGrams: 30,
	servingName: `1 ${long}`,
	units: [{ unit: long, grams: 30 }]
};
const meal = {
	id: 'm',
	name: long,
	items: [{ kind: 'food', foodId: 'f', name: long, amount: 1, unit: 'g', units: ['g'] }],
	kcal: 987,
	partial: false
};

const pages: [string, unknown, unknown][] = [
	['My foods', FoodsPage, { q: '', foods: [food] }],
	[
		'a food',
		FoodPage,
		{ food, usage: { recipeRows: 0, plannedEntries: 0, savedMeals: 0, logEntries: 0 } }
	],
	['My foods with no match', FoodsPage, { q: long, foods: [] }],
	['My meals', MealsPage, { meals: [meal] }],
	['a meal', MealPage, { meal, recipes: [{ id: 'r', title: long }] }]
];

// Tests do not load the app's web fonts, and each system's fallback has its own widths. Arial is
// close to DM Sans, and Liberation Sans (Linux) has exactly Arial's widths.
beforeAll(() => {
	for (const font of ['--font-sans', '--font-display'])
		document.documentElement.style.setProperty(font, "Arial, 'Liberation Sans', sans-serif");
});

afterEach(async () => {
	vi.unstubAllGlobals();
	document.body.style.width = '';
	await page.viewport(414, 896);
});

describe('a name with one very long word on a phone', () => {
	it.each(pages)('fits the width of %s', async (_, component, data) => {
		// 375 px less the layout's side padding.
		await page.viewport(335, 812);
		const screen = render(component as never, { data } as never);
		await expect.element(screen.getByText(long).first()).toBeInTheDocument();
		// Text can spill out of a box that itself fits, so check what the page would scroll to.
		const root = document.scrollingElement!;
		expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth);
		for (const el of screen.container.querySelectorAll<HTMLElement>('h1, li, li span'))
			expect(el.getBoundingClientRect().right).toBeLessThanOrEqual(root.clientWidth);
	});
});

const MON = '2030-02-04';
const days = weekDays(MON);
const week = { monday: MON, days, today: MON, explicitWeek: true };

const entry = (over: object) => ({
	id: 'e',
	date: MON,
	slot: 'lunch',
	kind: 'food',
	title: long,
	recipeId: null,
	servings: 1,
	cooked: null,
	drawn: 0,
	batchId: null,
	eatBy: null,
	pastEatBy: false,
	gone: false,
	foodId: 'f',
	amount: 2,
	unit: long,
	units: ['g', long],
	...over
});
const batch = {
	id: 'b',
	recipeId: 'r',
	title: long,
	cookedOn: MON,
	cookSlot: 'dinner',
	eatBy: days[4],
	cooked: 6,
	eaten: 1,
	spare: 5,
	free: 4,
	thrownOutAt: null,
	draws: [
		{ entryId: 'l', date: days[1], slot: 'lunch', servings: 1, pastEatBy: false, title: long }
	],
	state: 'fridge',
	leftOn: null
};
const planData = (entries: object[]) => ({
	...week,
	dayKcal: {},
	entries,
	recipes: [{ id: 'r', title: long, servings: 6 }],
	batches: [batch],
	meals: []
});
const longEntries = [
	entry({ id: 'f1' }),
	entry({ id: 'c1', slot: 'dinner', kind: 'cook', recipeId: 'r', cooked: 6, batchId: 'b' }),
	entry({ id: 'l1', date: days[1], kind: 'leftover', recipeId: 'r', batchId: 'b' })
];
const recipeData = {
	recipe: {
		id: 'r',
		title: long,
		servings: 4,
		totalMinutes: 30,
		sourceUrl: `https://${'sub.'.repeat(3)}${'very'.repeat(14)}.example/recipe`,
		ingredients: [{ rawText: `2 cups ${long}`, name: long }],
		instructions: [`Stir the ${long}`],
		plannedCount: 1,
		savedMealCount: 1
	},
	nutrition: {
		perServing: ZERO_MACROS,
		counted: 1,
		total: 1,
		partial: false,
		estimated: 0,
		rows: [true]
	}
};
const card = {
	id: 'r',
	title: long,
	servings: 4,
	totalMinutes: 30,
	ingredientCount: 2,
	sourceUrl: recipeData.recipe.sourceUrl
};
const logs = [
	{
		id: 'x',
		date: MON,
		slot: 'lunch',
		label: `${long}, 2 g`,
		foodId: null,
		recipeId: null,
		macros: ZERO_MACROS
	}
];

/** Visible text that leaves a box around it: what a reader sees as spilling or overlapping. */
const spills = (root: Element) => {
	const found: string[] = [];
	const nodes = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
	while (nodes.nextNode()) {
		const node = nodes.currentNode;
		if (!node.nodeValue?.trim() || node.parentElement!.closest('option, .sr-only')) continue;
		const range = document.createRange();
		range.selectNodeContents(node);
		const rects = [...range.getClientRects()].filter((r) => r.width > 0);
		if (rects.length === 0) continue;
		const right = Math.max(...rects.map((r) => r.right));
		const top = Math.min(...rects.map((r) => r.top));
		const bottom = Math.max(...rects.map((r) => r.bottom));
		for (let el = node.parentElement; el; el = el.parentElement) {
			const style = getComputedStyle(el);
			// What is inside a sideways scroller may be wider than the scroller itself.
			if (el.classList.contains('overflow-x-auto')) break;
			const box = el.getBoundingClientRect();
			// Letters may reach a little past a tight line's box, so up and down get some slack.
			const outside = right > box.right + 0.5 || top < box.top - 4 || bottom > box.bottom + 4;
			// Lists that scroll down hold more than they show.
			if (style.overflowY === 'auto' && right <= box.right + 0.5) break;
			if (style.display !== 'inline' && outside) {
				found.push(`"${node.nodeValue.trim().slice(0, 30)}" leaves ${el.tagName}.${el.className}`);
				break;
			}
			// Dialogs and menus float over what they sit in.
			if (style.position === 'fixed') break;
		}
	}
	return found;
};

const expectFits = () => {
	expect(spills(document.body)).toEqual([]);
	// Dialogs and lists that scroll down must not start to scroll sideways.
	for (const el of document.querySelectorAll('dialog, [popover], .overflow-y-auto'))
		expect(el.scrollWidth, el.className).toBeLessThanOrEqual(el.clientWidth);
	for (const el of [document.body, document.documentElement])
		expect(el.scrollWidth, el.tagName).toBeLessThanOrEqual(el.clientWidth);
};

const goneBatch = { ...batch, id: 'g', free: 0, state: 'thrown_out', leftOn: days[2] };

const longRow = {
	raw: `2 cups ${long}`,
	amount: '2',
	unit: 'cups',
	name: long,
	note: '',
	foodId: 'f',
	foodName: long
};
/** Answers food searches and suggestions with the long food. */
const stubFoods = () => {
	const found = { id: 'f', name: long, own: true, units: ['g', long] };
	const reply = { foods: [found], suggestions: [found] };
	vi.stubGlobal('fetch', async () => new Response(JSON.stringify(reply)));
};

const others: [string, unknown, object][] = [
	['the plan', PlanPage, { data: planData(longEntries) }],
	['leftovers', LeftoversPage, { data: { fridge: [batch], gone: [goneBatch] }, form: null }],
	['the recipe list', RecipesPage, { data: { q: long, total: 1, recipes: [card] } }],
	['the recipe list with no match', RecipesPage, { data: { q: long, total: 1, recipes: [] } }],
	['a recipe', RecipePage, { data: recipeData }],
	[
		'the grocery list',
		GroceryPage,
		{
			data: {
				...week,
				view: buildGroceryView({
					sources: [
						{
							meal: long,
							scale: 1,
							lines: [{ name: `tomato ${long}`, quantity: 2, unit: long, aisle: null }]
						}
					],
					cooks: 1,
					foods: 0,
					ticks: new Map(),
					extras: [{ id: 'x', name: long, quantity: null, unit: null, checked: false }],
					choices: new Map()
				})
			},
			form: null
		}
	],
	[
		'the ingredient rows of a recipe form',
		IngredientRows,
		{
			nutrition: true,
			rows: [longRow]
		}
	],
	[
		'the import page with a link it could not read',
		ImportPage,
		{
			data: { source: 'link', aiLeft: 5, dailyLimit: 20 },
			form: { reason: 'link-unreadable', link: `https://x.example/${long}`, message: 'Paste it.' }
		}
	],
	[
		'the review of an import',
		ImportPage,
		{
			data: { source: 'link', aiLeft: 5, dailyLimit: 20 },
			form: {
				source: 'text',
				review: {
					values: {
						title: long,
						servings: '4',
						totalMinutes: '',
						sourceUrl: '',
						ingredients: [longRow],
						steps: ''
					},
					info: {
						via: 'ai',
						ingredientCount: 1,
						needsCheck: 0,
						matching: 'matched',
						droppedIngredients: 0,
						droppedSteps: 0,
						printed: null
					}
				}
			}
		}
	]
];
/** Window widths, and what the layout's padding and sidebar leave for the page. */
const widths = [
	['a phone', 375, 343],
	['a 1280 px window', 1280, 968],
	['a 1440 px window', 1440, 1128]
] as const;
const setWidths = async (window: number, area: number) => {
	await page.viewport(window, 812);
	document.body.style.width = `${area}px`;
};

describe.each(widths)('one very long word on %s', (_, window, area) => {
	it.each(others)('fits %s', async (_, component, props) => {
		await setWidths(window, area);
		const screen = render(component as never, props as never);
		await expect.element(screen.container.firstElementChild as HTMLElement).toBeInTheDocument();
		expect(screen.container.textContent).toContain(long);
		expectFits();
	});

	it('fits the nutrition page, its quick log and its log', async () => {
		await setWidths(window, area);
		const goals = DEFAULT_GOALS;
		const view = buildNutritionView({ days, today: MON, planned: [], logs, goals } as never);
		const screen = render(
			NutritionPage as never,
			{
				data: { ...week, goals, view, recipes: [{ id: 'r', title: long }], meals: [meal] },
				form: null
			} as never
		);
		expectFits();
		await screen.getByRole('radio', { name: 'Recipe' }).click();
		expectFits();
		await screen.getByRole('radio', { name: 'Meal' }).click();
		await screen.getByLabelText('Saved meal').selectOptions(long);
		await expect.element(screen.getByTestId('log-meal-items')).toBeVisible();
		expectFits();
	});

	it('fits the confirmations for a recipe and a batch', async () => {
		await setWidths(window, area);
		const recipe = render(RecipePage as never, { data: recipeData } as never);
		await recipe.getByRole('button', { name: 'Delete' }).click();
		await expect.element(recipe.getByRole('dialog')).toBeVisible();
		expectFits();
		await recipe.unmount();
		const leftovers = render(
			LeftoversPage as never,
			{ data: { fridge: [batch], gone: [] }, form: null } as never
		);
		await leftovers.getByRole('button', { name: /^Throw out/ }).click();
		await expect.element(leftovers.getByRole('dialog')).toBeVisible();
		expectFits();
	});

	it('keeps plan entries clear of their remove buttons', async () => {
		await setWidths(window, area);
		const screen = render(PlanPage as never, { data: planData(longEntries) } as never);
		const buttons = [
			...screen.container.querySelectorAll('[data-testid="plan-entry"] > button')
		].filter((b) => b.getClientRects().length > 0);
		expect(buttons).toHaveLength(3);
		for (const button of buttons) {
			const space = parseFloat(getComputedStyle(button).paddingRight);
			const range = document.createRange();
			const parts = button.querySelectorAll('.wrap-anywhere');
			expect(parts.length).toBeGreaterThan(0);
			for (const part of parts) {
				range.selectNodeContents(part);
				expect(range.getBoundingClientRect().right).toBeLessThanOrEqual(
					button.getBoundingClientRect().right - space + 0.5
				);
			}
		}
	});

	it('fits the reason a slot cannot be saved as a meal', async () => {
		await setWidths(window, area);
		const screen = render(PlanPage as never, { data: planData(longEntries) } as never);
		await screen.getByRole('button', { name: 'Save Mon lunch as a meal' }).click();
		await screen.getByRole('button', { name: 'Save meal' }).click();
		await expect.element(screen.getByRole('alert')).toHaveTextContent(long);
		expectFits();
	});

	it('fits the confirmation for removing a cook', async () => {
		await setWidths(window, area);
		const screen = render(PlanPage as never, { data: planData(longEntries) } as never);
		await screen.getByRole('button', { name: /^Remove Avery.*Mon dinner$/ }).click();
		await expect.element(screen.getByRole('heading', { name: /^Remove Avery/ })).toBeVisible();
		expectFits();
	});

	it('fits an error that names an item of a logged meal', async () => {
		await setWidths(window, area);
		const goals = DEFAULT_GOALS;
		const view = buildNutritionView({ days, today: MON, planned: [], logs: [], goals });
		const errors = { mealId: `${long} no longer has the unit saved in this meal.` };
		const screen = render(
			NutritionPage as never,
			{
				data: { ...week, goals, view, recipes: [], meals: [meal] },
				form: { action: 'log', errors }
			} as never
		);
		await screen.getByRole('radio', { name: 'Meal' }).click();
		await expect.element(screen.getByText(errors.mealId)).toBeVisible();
		expectFits();
	});

	it('fits the foods found in the quick log', async () => {
		stubFoods();
		await setWidths(window, area);
		const goals = DEFAULT_GOALS;
		const view = buildNutritionView({ days, today: MON, planned: [], logs: [], goals });
		const screen = render(
			NutritionPage as never,
			{ data: { ...week, goals, view, recipes: [], meals: [] }, form: null } as never
		);
		await screen.getByRole('searchbox', { name: 'Food' }).fill('avery');
		await screen.getByRole('button', { name: 'Search' }).click();
		await screen.getByRole('button', { name: /^Avery.*Yours$/ }).click();
		await expect.element(screen.getByTestId('log-picked')).toBeVisible();
		expectFits();
	});

	it('fits a suggested food and the foods found for an ingredient', async () => {
		stubFoods();
		await setWidths(window, area);
		const row = { ...longRow, foodId: '', foodName: '' };
		const screen = render(IngredientRows as never, { nutrition: true, rows: [row] } as never);
		await expect.element(screen.getByText('Suggested', { exact: true })).toBeVisible();
		expectFits();
		await screen.getByRole('button', { name: 'Match food, row 1' }).click();
		await screen.getByLabelText('Find a food for row 1').fill('avery');
		await screen.getByRole('button', { name: 'Search' }).click();
		await expect.element(screen.getByRole('button', { name: /^Avery.*Yours$/ })).toBeVisible();
		expectFits();
	});

	it('fits the menu of a grocery item', async () => {
		await setWidths(window, area);
		const [, component, props] = others.find(([name]) => name === 'the grocery list')!;
		const screen = render(component as never, props as never);
		await screen.getByRole('button', { name: /^More for tomato/i }).click();
		await expect.element(screen.getByRole('dialog')).toBeVisible();
		expectFits();
	});
});

describe('ordinary words in the week grid', () => {
	const words =
		'Strawberries Cauliflower Blueberries Quesadillas Pomegranates Cheeseburgers Worcestershire'.split(
			' '
		);
	it.each(['food', 'cook', 'leftover'])('stay whole in a %s entry', async (kind) => {
		await setWidths(1280, 968);
		const screen = render(
			PlanPage as never,
			{
				data: planData(
					words.map((title, i) =>
						entry({ id: `w${i}`, date: days[i], kind, title, unit: 'g', cooked: 6 })
					)
				)
			} as never
		);
		for (const word of words) {
			const title = screen.getByText(word, { exact: true }).first().element();
			const range = document.createRange();
			range.selectNodeContents(title);
			const tops = [...range.getClientRects()].filter((r) => r.width > 0).map((r) => r.top);
			expect(new Set(tops).size, word).toBe(1);
		}
		// They stay inside their entry too.
		for (const box of screen.container.querySelectorAll('[data-testid="plan-entry"]')) {
			const range = document.createRange();
			range.selectNodeContents(box.querySelector('button')!);
			for (const r of range.getClientRects())
				expect(r.right, box.textContent!).toBeLessThanOrEqual(box.getBoundingClientRect().right);
		}
	});
});

/** Whether any line of an element's text touches a box. */
const touches = (el: Element, box: DOMRect) => {
	const nodes = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
	const lines: DOMRect[] = [];
	while (nodes.nextNode()) {
		const range = document.createRange();
		range.selectNodeContents(nodes.currentNode);
		lines.push(...range.getClientRects());
	}
	return lines.some(
		(r) =>
			r.width > 0 &&
			r.right > box.left + 0.5 &&
			r.left < box.right - 0.5 &&
			// A line's box is a little taller than its letters.
			r.bottom > box.top + 2 &&
			r.top < box.bottom - 2
	);
};

describe.each(widths)('long lists and crowded rows on %s', (_, window, area) => {
	const ordinary = [
		'Lemon ricotta pancakes with blueberries',
		'Slow roasted tomato and white bean soup',
		'Crispy sesame tofu with garlic broccoli'
	];
	it.each([
		['ordinary names', ordinary],
		['very long words', [long]]
	])('scrolls the lists of the Add dialog, with %s', async (_, names) => {
		const many = Array.from({ length: 9 }, (_, i) => `${names[i % names.length]} ${i + 1}`);
		const foods = many.map((name, i) => ({ id: `f${i}`, name, own: true, units: ['g'] }));
		vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ foods })));
		await setWidths(window, area);
		const items = names.slice(0, 2).map((name) => ({ ...meal.items[0], name }));
		const data = {
			...planData([]),
			recipes: many.map((title, i) => ({ id: `r${i}`, title, servings: 4 })),
			meals: many.map((name, i) => ({ ...meal, id: `m${i}`, name, items }))
		};
		const screen = render(PlanPage as never, { data } as never);
		await screen.getByRole('button', { name: 'Add to Mon dinner' }).click();
		for (const tab of ['Recipe', 'Food', 'Meal']) {
			await screen.getByRole('tab', { name: tab }).click();
			if (tab === 'Food') await screen.getByLabelText('Search foods').fill('a');
			await expect.element(screen.getByRole('radio').nth(8)).toBeInTheDocument();
			expectFits();
			const list = screen.getByRole('group', { name: tab }).element();
			expect(list.scrollHeight, tab).toBeGreaterThan(list.clientHeight);
			for (const row of list.querySelectorAll('label'))
				expect(row.scrollHeight, row.textContent!).toBeLessThanOrEqual(row.clientHeight);
		}
	});

	it('keeps the remove button of a plan entry clear of its text', async () => {
		await setWidths(window, area);
		const titles = [
			'Pomegranates, raw',
			'Strawberries, raw',
			'Worcestershire sauce',
			'Cauliflower',
			'Big mushroomburger',
			long
		];
		const entries = (['food', 'cook', 'leftover'] as const).flatMap((kind, k) =>
			titles.map((title, i) =>
				entry({ id: `${k}-${i}`, date: days[i], kind, title, unit: 'g', cooked: 6 })
			)
		);
		const screen = render(PlanPage as never, { data: planData(entries) } as never);
		const boxes = [...screen.container.querySelectorAll('[data-testid="plan-entry"]')].filter(
			(b) => b.getClientRects().length > 0
		);
		expect(boxes).toHaveLength(entries.length);
		for (const box of boxes) {
			const remove = box.querySelector('form button')!.getBoundingClientRect();
			expect(remove.width).toBeGreaterThanOrEqual(24);
			for (const line of box.querySelectorAll('button:first-child > span'))
				expect(touches(line, remove), line.textContent!).toBe(false);
		}
		expectFits();
	});

	it.each([
		['Strawberries', [[2, 'extraheapingspoonful']]],
		[
			'Strawberries',
			[
				[2, 'cup'],
				[3, 'tbsp'],
				[1, 'can']
			]
		],
		[
			'Worcestershire',
			[
				[2, 'cup'],
				[1, 'tbsp']
			]
		],
		['Pomegranates', [[2, 'large bunch']]],
		['Milk', [[2, 'cup']]]
	] as [string, [number, string][]][])(
		'keeps the grocery name "%s" whole beside %j',
		async (word, amounts) => {
			await setWidths(window, area);
			const lines = amounts.map(([quantity, unit]) => ({
				name: word,
				quantity,
				unit,
				aisle: null
			}));
			const view = buildGroceryView({
				sources: [{ meal: 'Pancakes', scale: 1, lines }],
				cooks: 1,
				foods: 0,
				ticks: new Map(),
				extras: [],
				choices: new Map()
			});
			const screen = render(GroceryPage as never, { data: { ...week, view }, form: null } as never);
			const name = screen.getByText(word, { exact: true }).first().element();
			const range = document.createRange();
			range.selectNodeContents(name);
			expect(range.getClientRects()).toHaveLength(1);
			if (word === 'Milk') {
				// A short amount stays beside the name.
				const amount = screen.getByText('2 cup', { exact: true }).first().element();
				expect(amount.getBoundingClientRect().left).toBeGreaterThan(
					name.getBoundingClientRect().left
				);
				expect(amount.getBoundingClientRect().top).toBeLessThan(
					name.closest('button')!.getBoundingClientRect().top +
						name.closest('button')!.clientHeight / 2
				);
			}
			expectFits();
		}
	);
});
