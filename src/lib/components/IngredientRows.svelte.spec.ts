import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import IngredientRows from './IngredientRows.svelte';

const rows = [
	{ raw: '1 lb ground turkey', amount: '1', unit: 'lb', name: 'ground turkey', note: '' },
	{ raw: '2 tbsp chili powder', amount: '2', unit: 'tbsp', name: 'chili powder', note: '' }
];

const names = (screen: ReturnType<typeof render>) =>
	[...screen.container.querySelectorAll<HTMLInputElement>('input[name="ingredientName"]')].map(
		(input) => input.value
	);

describe('IngredientRows', () => {
	it('moves a row and keeps its details', async () => {
		const screen = render(IngredientRows, { rows });
		await screen.getByRole('button', { name: 'Move row 2 up' }).click();
		expect(names(screen)).toEqual(['chili powder', 'ground turkey', '']);
		await expect.element(screen.getByLabelText('Amount, row 1')).toHaveValue('2');
		await expect.element(screen.getByLabelText('Unit, row 1')).toHaveValue('tbsp');
	});

	it('removes a row and adds an empty one', async () => {
		const screen = render(IngredientRows, { rows });
		await screen.getByRole('button', { name: 'Remove row 1' }).click();
		expect(names(screen)).toEqual(['chili powder', '']);
		await screen.getByRole('button', { name: 'Add ingredient' }).click();
		expect(names(screen)).toEqual(['chili powder', '', '']);
	});

	it('turns pasted lines into parsed rows after the existing ones', async () => {
		const screen = render(IngredientRows, { rows });
		await screen.getByLabelText('Paste ingredient lines').fill('1 cup rice\nSalt to taste');
		await screen.getByRole('button', { name: 'Add lines' }).click();
		expect(names(screen)).toEqual(['ground turkey', 'chili powder', 'rice', 'Salt', '']);
		await expect.element(screen.getByLabelText('Unit, row 3')).toHaveValue('cup');
		await expect.element(screen.getByLabelText('Paste ingredient lines')).toHaveValue('');
		const chips = [...screen.container.querySelectorAll('[data-status]')].map((el) =>
			el.getAttribute('data-status')
		);
		expect(chips).toEqual(['parsed', 'parsed', 'parsed', 'skipped']);
	});

	it('updates the chip and drops the line as written when a field is edited', async () => {
		const screen = render(IngredientRows, { rows });
		const hidden = () =>
			screen.container.querySelectorAll<HTMLInputElement>('input[name="ingredientRaw"]')[0].value;
		expect(hidden()).toBe('1 lb ground turkey');
		await screen.getByLabelText('Unit, row 1').fill('scoop');
		expect(hidden()).toBe('');
		await expect
			.element(screen.container.querySelector<HTMLElement>('[data-row="1"] [data-status]'))
			.toHaveTextContent('Check');
	});
});

describe('IngredientRows with nutrition', () => {
	const onion = { id: 'f-onion', name: 'Onions, raw', own: false, units: ['g', 'each', 'cup'] };
	const cilantro = { id: 'f-cil', name: 'Coriander leaves, raw', own: false, units: ['g'] };

	/** Answers suggestion and search requests; records the URLs asked for. */
	const stubFetch = (
		suggestions: unknown[] = [],
		foods: unknown[] = [],
		search: unknown[] = []
	) => {
		const calls: string[] = [];
		vi.stubGlobal(
			'fetch',
			vi.fn(async (url: string) => {
				calls.push(url);
				const body = url.includes('food-suggestions') ? { suggestions, foods } : { foods: search };
				return new Response(JSON.stringify(body), { status: 200 });
			})
		);
		return calls;
	};

	const posted = (screen: ReturnType<typeof render>, name: string) =>
		[...screen.container.querySelectorAll<HTMLInputElement>(`input[name="${name}"]`)].map(
			(input) => input.value
		);

	afterEach(() => vi.unstubAllGlobals());

	const onionRow = { raw: '1 onion', amount: '1', unit: '', name: 'yellow onion', note: '' };

	it('shows a suggestion but posts no food until it is used', async () => {
		const calls = stubFetch([onion]);
		const screen = render(IngredientRows, { rows: [onionRow], nutrition: true });
		await expect.element(screen.getByText('Onions, raw')).toBeVisible();
		expect(calls[0]).toContain('name=yellow%20onion');
		expect(posted(screen, 'ingredientFoodId')).toEqual(['', '']);

		await screen.getByRole('button', { name: 'Use suggested food, row 1' }).click();
		expect(posted(screen, 'ingredientFoodId')).toEqual(['f-onion', '']);
		expect(posted(screen, 'ingredientFoodName')[0]).toBe('Onions, raw');
		// "1 onion" with an each unit converts, so no grams are asked for.
		expect(screen.container.querySelector('input[id^="grams-"]')).toBeNull();
		expect(posted(screen, 'ingredientGrams')).toEqual(['', '']);
	});

	it('dismisses a suggestion for good', async () => {
		stubFetch([onion]);
		const screen = render(IngredientRows, { rows: [onionRow], nutrition: true });
		await screen.getByRole('button', { name: 'Dismiss suggested food, row 1' }).click();
		await expect
			.element(screen.getByText('No food linked, so it adds no nutrition.'))
			.toBeVisible();
		expect(posted(screen, 'ingredientFoodId')).toEqual(['', '']);
	});

	it('asks for grams only when the amount does not convert for the food', async () => {
		stubFetch([], [cilantro]);
		const screen = render(IngredientRows, {
			rows: [
				{
					raw: '',
					amount: '1',
					unit: 'bunch',
					name: 'cilantro',
					note: '',
					foodId: 'f-cil',
					foodName: cilantro.name
				},
				{
					raw: '',
					amount: '200',
					unit: 'g',
					name: 'rice',
					note: '',
					foodId: 'f-rice',
					foodName: 'Rice'
				}
			],
			nutrition: true,
			foodUnits: { 'f-cil': ['g'], 'f-rice': ['g'] }
		});
		await expect.element(screen.getByLabelText('About how many grams?')).toBeVisible();
		expect(screen.container.querySelectorAll('input[id^="grams-"]')).toHaveLength(1);
		await screen.getByLabelText('About how many grams?').fill('60');
		expect(posted(screen, 'ingredientGrams')).toEqual(['60', '', '']);
	});

	it('links a food found by search and clears it again', async () => {
		stubFetch([null], [], [onion]);
		const screen = render(IngredientRows, { rows: [onionRow], nutrition: true });
		await screen.getByRole('button', { name: 'Match food, row 1' }).click();
		await expect
			.element(screen.getByLabelText('Find a food for row 1'))
			.toHaveValue('yellow onion');
		await screen.getByRole('button', { name: 'Search' }).click();
		await screen.getByRole('button', { name: 'Onions, raw' }).click();
		expect(posted(screen, 'ingredientFoodId')[0]).toBe('f-onion');
		await screen.getByRole('button', { name: 'Clear food, row 1' }).click();
		expect(posted(screen, 'ingredientFoodId')[0]).toBe('');
	});

	it('shows no food controls or fields without nutrition (import review)', async () => {
		const calls = stubFetch([onion]);
		const screen = render(IngredientRows, { rows: [onionRow] });
		expect(screen.container.querySelector('[data-food]')).toBeNull();
		expect(posted(screen, 'ingredientFoodId')).toEqual([]);
		expect(calls).toEqual([]);
	});
});

describe('IngredientRows with AI matches', () => {
	const cil = {
		id: 'f-cil',
		kcalPer100g: 23,
		proteinPer100g: 2,
		carbsPer100g: 4,
		fatPer100g: 0,
		units: {}
	};
	const rice = {
		id: 'f-rice',
		kcalPer100g: 130,
		proteinPer100g: 3,
		carbsPer100g: 28,
		fatPer100g: 0,
		units: {}
	};
	const aiRows = [
		{
			raw: '1 bunch cilantro',
			amount: '1',
			unit: 'bunch',
			name: 'cilantro',
			note: '',
			foodId: 'f-cil',
			foodName: 'Coriander leaves, raw',
			foodMatch: 'ai' as const,
			grams: '100',
			gramsSource: 'ai' as const
		},
		{
			raw: '200 g rice',
			amount: '200',
			unit: 'g',
			name: 'rice',
			note: '',
			foodId: 'f-rice',
			foodName: 'Rice',
			foodMatch: 'ai' as const
		}
	];
	const posted = (screen: ReturnType<typeof render>, name: string) =>
		[...screen.container.querySelectorAll<HTMLInputElement>(`input[name="${name}"]`)].map(
			(input) => input.value
		);

	afterEach(() => vi.unstubAllGlobals());
	const quietFetch = () =>
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => new Response(JSON.stringify({ suggestions: [], foods: [] })))
		);

	it('marks AI matches and estimates, and an edited estimate becomes the user’s', async () => {
		quietFetch();
		const screen = render(IngredientRows, {
			rows: aiRows,
			nutrition: true,
			foodNutrition: { 'f-cil': cil, 'f-rice': rice }
		});
		expect(screen.container.querySelectorAll('[data-ai-match]')).toHaveLength(2);
		await expect
			.element(screen.getByText('AI estimate: 100 g. Change it if you know better.'))
			.toBeVisible();
		expect(posted(screen, 'ingredientGramsSource')).toEqual(['ai', '', '']);
		expect(posted(screen, 'ingredientFoodMatch')).toEqual(['ai', 'ai', '']);
		await screen.getByLabelText('AI estimate (g)').fill('80');
		expect(posted(screen, 'ingredientGramsSource')).toEqual(['user', '', '']);
		await expect.element(screen.getByLabelText('About how many grams?')).toHaveValue('80');
	});

	it('previews nutrition per serving and follows a cleared row', async () => {
		quietFetch();
		const screen = render(IngredientRows, {
			rows: aiRows,
			nutrition: true,
			preview: true,
			servings: '2',
			foodNutrition: { 'f-cil': cil, 'f-rice': rice }
		});
		// (100 g × 23 + 200 g × 130) / 2 = 141.5 kcal
		const kcal = () =>
			screen.container.querySelector('[data-preview-value="Calories"]')?.textContent;
		expect(kcal()).toBe('142 kcal');
		await expect.element(screen.getByText('Includes 1 AI-estimated weight.')).toBeVisible();
		await screen.getByRole('button', { name: 'Clear food, row 2' }).click();
		expect(kcal()).toBe('12 kcal');
		await expect.element(screen.getByText('1 of 2 ingredients have no nutrition.')).toBeVisible();
	});

	it('asks for servings before previewing', async () => {
		quietFetch();
		const screen = render(IngredientRows, {
			rows: aiRows,
			nutrition: true,
			preview: true,
			servings: ''
		});
		await expect
			.element(screen.getByText('Add servings to see nutrition per serving.'))
			.toBeVisible();
	});

	it('applies "Match with AI" results and sends cleared rows as cleared', async () => {
		const calls: { url: string; body: unknown }[] = [];
		vi.stubGlobal(
			'fetch',
			vi.fn(async (url: string, init?: RequestInit) => {
				if (url.includes('food-match')) {
					calls.push({ url, body: JSON.parse(String(init?.body)) });
					return new Response(
						JSON.stringify({
							status: 'matched',
							rows: [
								{
									index: 0,
									foodId: 'f-onion',
									foodName: 'Onions, raw',
									foodMatch: 'ai',
									units: ['g', 'each'],
									nutrition: null,
									grams: '',
									gramsSource: null
								}
							]
						})
					);
				}
				return new Response(JSON.stringify({ suggestions: [null, null], foods: [] }));
			})
		);
		const screen = render(IngredientRows, {
			rows: [
				{ raw: '', amount: '1', unit: '', name: 'onion', note: '' },
				{
					raw: '',
					amount: '1',
					unit: 'bunch',
					name: 'parsley',
					note: '',
					foodId: 'f-p',
					foodName: 'Parsley'
				}
			],
			nutrition: true,
			aiMatch: true
		});
		await screen.getByRole('button', { name: 'Clear food, row 2' }).click();
		await screen.getByRole('button', { name: 'Match with AI' }).click();
		await expect.element(screen.getByText('Matched 1 row. Check them, then save.')).toBeVisible();
		expect(posted(screen, 'ingredientFoodId').slice(0, 2)).toEqual(['f-onion', '']);
		const sent = (calls[0].body as { rows: { cleared: boolean; name: string }[] }).rows;
		expect(sent.slice(0, 2).map((r) => [r.name, r.cleared])).toEqual([
			['onion', false],
			['parsley', true]
		]);
	});

	it('shows the cap message and changes nothing', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async (url: string) =>
				url.includes('food-match')
					? new Response(JSON.stringify({ status: 'limit', rows: [] }))
					: new Response(JSON.stringify({ suggestions: [null], foods: [] }))
			)
		);
		const screen = render(IngredientRows, {
			rows: [{ raw: '', amount: '1', unit: '', name: 'onion', note: '' }],
			nutrition: true,
			aiMatch: true
		});
		await screen.getByRole('button', { name: 'Match with AI' }).click();
		await expect
			.element(screen.getByText('AI matching is unavailable until tomorrow (daily limit reached).'))
			.toBeVisible();
		expect(posted(screen, 'ingredientFoodId')[0]).toBe('');
	});

	it('drops an AI estimate when the user picks another food', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async (url: string) =>
				url.includes('/plan/foods')
					? new Response(
							JSON.stringify({
								foods: [{ id: 'f-pars', name: 'Parsley, fresh', own: false, units: ['g'] }]
							})
						)
					: new Response(JSON.stringify({ suggestions: [], foods: [] }))
			)
		);
		const screen = render(IngredientRows, { rows: [aiRows[0]], nutrition: true });
		await screen.getByRole('button', { name: 'Change food, row 1' }).click();
		await screen.getByRole('button', { name: 'Search' }).click();
		await screen.getByRole('button', { name: 'Parsley, fresh' }).click();
		expect(posted(screen, 'ingredientFoodId')[0]).toBe('f-pars');
		await expect.element(screen.getByLabelText('About how many grams?')).toHaveValue('');
		expect(posted(screen, 'ingredientGramsSource')[0]).toBe('');
	});

	it('keeps a row the user changed while Match with AI was running', async () => {
		let release: (r: Response) => void = () => {};
		vi.stubGlobal(
			'fetch',
			vi.fn((url: string) =>
				url.includes('food-match')
					? new Promise<Response>((r) => (release = r))
					: Promise.resolve(new Response(JSON.stringify({ suggestions: [null], foods: [] })))
			)
		);
		const screen = render(IngredientRows, {
			rows: [
				{
					raw: '',
					amount: '1',
					unit: 'bunch',
					name: 'parsley',
					note: '',
					foodId: 'f-p',
					foodName: 'Parsley'
				}
			],
			nutrition: true,
			aiMatch: true,
			foodUnits: { 'f-p': ['g'] }
		});
		await screen.getByRole('button', { name: 'Match with AI' }).click();
		await screen.getByLabelText('About how many grams?').fill('50');
		release(
			new Response(
				JSON.stringify({
					status: 'matched',
					rows: [
						{
							index: 0,
							foodId: 'f-p',
							foodName: 'Parsley',
							foodMatch: null,
							units: ['g'],
							nutrition: null,
							grams: '60',
							gramsSource: 'ai'
						}
					]
				})
			)
		);
		await expect.element(screen.getByText('Nothing new to match.')).toBeVisible();
		await expect.element(screen.getByLabelText('About how many grams?')).toHaveValue('50');
		expect(posted(screen, 'ingredientGramsSource')[0]).toBe('user');
	});

	it('offers no Match with AI button unless asked', () => {
		quietFetch();
		const screen = render(IngredientRows, { rows: aiRows, nutrition: true });
		expect(screen.container.textContent).not.toContain('Match with AI');
	});

	const beans = {
		id: 'f-beans',
		kcalPer100g: 100,
		proteinPer100g: 5,
		carbsPer100g: 20,
		fatPer100g: 1,
		units: {}
	};
	const canRow = {
		raw: '1 can (400 g) beans',
		amount: '1',
		unit: 'can',
		name: 'beans',
		note: '400 g',
		foodId: 'f-beans',
		foodName: 'Beans'
	};
	const printed = { calories: 750, proteinG: 42, carbsG: null, fatG: null };

	it('counts a weight written in the note and asks for no grams', () => {
		quietFetch();
		const screen = render(IngredientRows, {
			rows: [canRow],
			nutrition: true,
			foodNutrition: { 'f-beans': beans }
		});
		expect(screen.container.querySelector('[data-converted]')?.textContent).toBe('= 400 g');
		expect(screen.container.textContent).not.toContain('About how many grams?');
	});

	it('keeps the grams field while the user retypes a weight', async () => {
		quietFetch();
		const screen = render(IngredientRows, {
			rows: [{ ...canRow, grams: '240' }],
			nutrition: true,
			foodNutrition: { 'f-beans': beans }
		});
		const field = screen.getByLabelText('About how many grams?');
		await field.fill('');
		await expect.element(screen.getByText('Leave this empty to use')).toBeVisible();
		await field.fill('250');
		expect(posted(screen, 'ingredientGrams')[0]).toBe('250');
	});

	it('compares the preview with printed nutrition and says when calories are far off', () => {
		quietFetch();
		const show = (servings: string) =>
			render(IngredientRows, {
				rows: [canRow],
				nutrition: true,
				preview: true,
				servings,
				printed,
				foodNutrition: { 'f-beans': beans }
			}).container;
		const off = show('1'); // 400 kcal
		expect(off.querySelector('[data-printed]')?.textContent).toContain('750 kcal, 42 g protein');
		expect(off.querySelector('[data-printed-off]')?.textContent).toContain('47% lower');
		expect(show('').querySelector('[data-printed-off]')).toBeNull();
	});
});
