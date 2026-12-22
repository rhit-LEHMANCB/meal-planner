import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { singular, suggestQuery } from './food-match';
import { COMMON_FOODS, isUsualFood, offerForRow, planSearch, rankFoods } from './food-search';

// The shared USDA names, read from the seed migration so the table below checks the real data.
const seed = readFileSync('drizzle/0006_usda_sr_legacy.sql', 'utf8');
const usdaNames = [...seed.matchAll(/^\('[0-9a-f-]{36}', NULL, '((?:[^']|'')*)', 'usda'/gm)].map(
	(m) => m[1].replace(/''/g, "'")
);
const usda = usdaNames.map((name) => ({ name, own: false }));

const search = (query: string, foods = usda, limit = 20, partial = false) => {
	const plan = planSearch(query);
	return plan ? rankFoods(plan, foods, limit, { partial }) : [];
};
const names = (query: string, foods = usda, limit = 20) =>
	search(query, foods, limit).map((r) => r.food.name);
/** What a recipe row suggests: the top hit for the name's query, when confident. */
const suggestion = (ingredient: string) => {
	const [best] = search(suggestQuery(ingredient), usda, 1, true);
	return best?.confident ? best.food.name : null;
};

describe('the USDA seed', () => {
	it('is read in full', () => {
		expect(usdaNames).toHaveLength(7793);
	});

	it('has every food the common ingredients name', () => {
		const known = new Set(usdaNames);
		const missing = Object.values(COMMON_FOODS).filter((name) => !known.has(name));
		expect(missing).toEqual([]);
	});

	it('keys common ingredients by singular words, so each key can match', () => {
		const keys = Object.keys(COMMON_FOODS);
		expect(keys.filter((k) => k.split(' ').map(singular).join(' ') !== k)).toEqual([]);
	});
});

describe('common ingredients suggest their plain food', () => {
	it.each([
		// Issue 57.
		['whole milk', 'Milk, whole, 3.25% milkfat, with added vitamin D'],
		['kosher salt', 'Salt, table'],
		['ground coriander', 'Spices, coriander seed'],
		['medium ripe avocados', 'Avocados, raw, all commercial varieties'],
		['200 g spaghetti', 'Pasta, dry, enriched'],
		// Common ingredients, including ones that already worked.
		['2 large eggs', 'Egg, whole, raw, fresh'],
		['flour tortillas', 'Tortillas, ready-to-bake or -fry, flour, without added calcium'],
		['small flour tortillas', 'Tortillas, ready-to-bake or -fry, flour, without added calcium'],
		['corn tortillas', 'Tortillas, ready-to-bake or -fry, corn'],
		['taco seasoning', 'Seasoning mix, dry, taco, original'],
		['butter', 'Butter, salted'],
		['unsalted butter', 'Butter, without salt'],
		['olive oil', 'Oil, olive, salad or cooking'],
		['extra-virgin olive oil', 'Oil, olive, salad or cooking'],
		['chicken breast', 'Chicken, broiler or fryers, breast, skinless, boneless, meat only, raw'],
		[
			'boneless skinless chicken thighs',
			'Chicken, broilers or fryers, dark meat, thigh, meat only, raw'
		],
		['garlic', 'Garlic, raw'],
		['3 cloves garlic, minced', 'Garlic, raw'],
		['1 yellow onion, diced', 'Onions, raw'],
		['rice', 'Rice, white, long-grain, regular, raw, enriched'],
		['long-grain white rice', 'Rice, white, long-grain, regular, raw, enriched'],
		[
			'brown rice',
			"Rice, brown, long-grain, raw (Includes foods for USDA's Food Distribution Program)"
		],
		['all-purpose flour', 'Wheat flour, white, all-purpose, enriched, bleached'],
		['flour', 'Wheat flour, white, all-purpose, enriched, bleached'],
		['sugar', 'Sugars, granulated'],
		['brown sugar', 'Sugars, brown'],
		['black pepper', 'Spices, pepper, black'],
		['freshly ground black pepper', 'Spices, pepper, black'],
		['salt and pepper to taste', 'Salt, table'],
		['cheddar', "Cheese, cheddar (Includes foods for USDA's Food Distribution Program)"],
		['shredded sharp cheddar cheese', 'Cheese, cheddar, sharp, sliced'],
		['spaghetti', 'Pasta, dry, enriched'],
		['freshly grated parmesan', 'Cheese, parmesan, grated'],
		['mozzarella', 'Cheese, mozzarella, whole milk'],
		['ground beef', 'Beef, ground, 80% lean meat / 20% fat, raw'],
		['ground turkey', 'Turkey, Ground, raw'],
		['heavy cream', 'Cream, fluid, heavy whipping'],
		['sour cream', 'Cream, sour, cultured'],
		['cream cheese', 'Cheese, cream'],
		['baking soda', 'Leavening agents, baking soda'],
		['baking powder', 'Leavening agents, baking powder, double-acting, sodium aluminum sulfate'],
		['vanilla extract', 'Vanilla extract'],
		['honey', 'Honey'],
		['soy sauce', 'Soy sauce made from soy and wheat (shoyu)'],
		['lemon juice', 'Lemon juice, raw'],
		['tomatoes', 'Tomatoes, red, ripe, raw, year round average'],
		['cherry tomatoes', 'Tomatoes, red, ripe, raw, year round average'],
		['canned diced tomatoes', 'Tomatoes, crushed, canned'],
		['potatoes', 'Potatoes, flesh and skin, raw'],
		['carrots', 'Carrots, raw'],
		['celery', 'Celery, raw'],
		['broccoli', 'Broccoli, raw'],
		['spinach', 'Spinach, raw'],
		['red bell pepper', 'Peppers, sweet, red, raw'],
		['jalapeno', 'Peppers, jalapeno, raw'],
		['mushrooms', 'Mushrooms, white, raw'],
		['cilantro', 'Coriander (cilantro) leaves, raw'],
		['fresh parsley', 'Parsley, fresh'],
		['basil', 'Basil, fresh'],
		['ground cumin', 'Spices, cumin seed'],
		['paprika', 'Spices, paprika'],
		['cinnamon', 'Spices, cinnamon, ground'],
		['nutmeg', 'Spices, nutmeg, ground'],
		['green onions', 'Onions, spring or scallions (includes tops and bulb), raw'],
		['black beans', 'Beans, black, mature seeds, raw'],
		['chickpeas', 'Chickpeas (garbanzo beans, bengal gram), mature seeds, raw'],
		['chicken broth', 'Soup, chicken broth, ready-to-serve'],
		['rolled oats', 'Cereals, oats, regular and quick, not fortified, dry'],
		['bananas', 'Bananas, raw'],
		['blueberries', 'Blueberries, raw'],
		['strawberries', 'Strawberries, raw'],
		['almonds', 'Nuts, almonds'],
		['greek yogurt', 'Yogurt, Greek, plain, whole milk'],
		['salmon', 'Fish, salmon, Atlantic, farmed, raw'],
		['shrimp', 'Crustaceans, shrimp, raw'],
		['red wine vinegar', 'Vinegar, red wine'],
		['maple syrup', 'Syrups, maple'],
		['water', 'Beverages, water, tap, drinking'],
		['zucchini', 'Squash, summer, zucchini, includes skin, raw'],
		['kale', 'Kale, raw'],
		['peas', 'Peas, green, raw'],
		['green beans', 'Beans, snap, green, raw'],
		['egg noodles', 'Noodles, egg, dry, enriched'],
		['sesame oil', 'Oil, sesame, salad or cooking'],
		['gouda', 'Cheese, gouda']
	])('%s → %s', (ingredient, food) => {
		expect(suggestion(ingredient)).toBe(food);
	});
});

describe('planSearch', () => {
	it('splits core words from descriptors', () => {
		expect(planSearch('kosher salt')).toMatchObject({
			core: [{ singular: 'salt', stem: 'salt' }],
			soft: [{ singular: 'kosher', stem: 'kosher' }],
			aliases: ['Salt, table']
		});
	});

	it('keeps descriptors as core words when there is nothing else', () => {
		expect(planSearch('ground')).toMatchObject({ core: [{ singular: 'ground' }], soft: [] });
	});

	it('prefers the alias of the whole query over a shorter one', () => {
		expect(planSearch('unsalted butter')?.aliases).toEqual(['Butter, without salt']);
		expect(planSearch('canned tomatoes')?.aliases).toEqual([]);
	});

	it('ignores punctuation and single letters, but keeps "%" and digits', () => {
		expect(planSearch('Salt, table')?.core.map((w) => w.singular)).toEqual(['salt', 'table']);
		expect(planSearch('2% milk')?.core.map((w) => w.singular)).toEqual(['2%', 'milk']);
		expect(planSearch('a')?.core.map((w) => w.singular)).toEqual(['a']);
		expect(planSearch('%')?.core.map((w) => w.stem)).toEqual(['%']);
		expect(planSearch('  ')).toBeNull();
	});
});

describe('rankFoods', () => {
	const own = (name: string) => ({ name, own: true });

	it('ranks own foods first', () => {
		const mine = own('Salted caramel bar');
		expect(names('salt', [...usda, mine])[0]).toBe(mine.name);
	});

	it('ranks a partial own match after shared full matches', () => {
		const tapenade = own('Olive tapenade');
		const found = search('olive oil', [...usda, tapenade], 20, true);
		expect(found[0].food.name).toBe('Oil, olive, salad or cooking');
		const dressing = own('Italian dressing');
		const [best] = search('italian parsley', [...usda, dressing], 1, true);
		expect(best).toMatchObject({ food: { name: 'Parsley, fresh' }, confident: true });
	});

	it('finds own foods by a word or the start of a word', () => {
		const yogurt = own('Greek yogurt');
		expect(names('yog', [yogurt])).toEqual(['Greek yogurt']);
		expect(names('greek', [yogurt])).toEqual(['Greek yogurt']);
		expect(names('YOGURT greek', [yogurt])).toEqual(['Greek yogurt']);
	});

	it('never links an own food by an alias', () => {
		expect(names('kosher salt', [own('Salt, table')]).length).toBe(1);
		expect(search('kosher salt', [own('Salt, table')])[0].kind).toBe('full');
	});

	it('requires every core word while enough foods have them all', () => {
		const found = names('chicken thigh');
		expect(found.length).toBeGreaterThanOrEqual(3);
		expect(found.every((n) => /chicken/i.test(n) && /thigh/i.test(n))).toBe(true);
	});

	it('falls back to foods with some of the words when too few have all', () => {
		const found = search('greek kale', usda, 20, true);
		expect(found[0]).toMatchObject({
			food: { name: 'Kale, raw' },
			kind: 'partial',
			confident: true
		});
		expect(search('italian parsley', usda, 1, true)[0].food.name).toBe('Parsley, fresh');
		expect(names('greek kale')).toEqual([]);
	});

	it('offers nothing for a spice blend that is not in the list', () => {
		const partial = (query: string) => search(query, usda, 8, true).map((r) => r.food.name);
		expect(partial('southwest spice blend')).toEqual([]);
		expect(partial('mexican spice blend')).toEqual([]);
		expect(partial('everything bagel seasoning')).toEqual([]);
		// Not a single spice either, and the packet it comes in is no match.
		expect(partial('garlic herb seasoning')).toEqual([]);
		expect(partial('lemon pepper seasoning')).toEqual([]);
		expect(partial('old bay seasoning')).toEqual([]);
		expect(partial('onion spice blend')).toEqual([]);
		expect(partial('chinese five spice powder')).toEqual([]);
		expect(partial('italian herbs')).toEqual([]);
		expect(partial('herbs de provence blend')).toEqual([]);
		expect(partial('chili powder')[0]).toBe('Spices, chili powder');
		expect(partial('chicken seasoning')).toEqual([]);
		expect(partial('poultry seasoning')).toEqual(['Spices, poultry seasoning']);
		// Manual search still finds what the words appear in.
		expect(names('chicken seasoning')[0]).toMatch(/rotisserie/);
		expect(partial('southwest spice blend packet')).toEqual([]);
		expect(partial('southwest spice blend pack')).toEqual([]);
		expect(partial('taco spice blend')).toEqual(['Seasoning mix, dry, taco, original']);
		// A blend of something else still matches by its own words.
		expect(partial('mexican cheese blend')[0]).toBe('Cheese, Mexican blend');
	});

	it('does not suggest a weak partial match', () => {
		expect(suggestion('vanilla bean paste')).toBeNull();
		expect(search('vanilla bean paste', usda, 1, true)[0]?.confident).toBe(false);
	});

	it('finds nothing when no word matches', () => {
		expect(names('zzzqqq')).toEqual([]);
		expect(names('qa-fd-nomatch-zzz-123', [own('Greek yogurt')])).toEqual([]);
	});

	it('ranks the plain food above processed and branded forms', () => {
		expect(names('eggs').slice(0, 3)).toEqual([
			'Egg, whole, raw, fresh',
			'Egg, yolk, raw, fresh',
			'Egg, white, raw, fresh'
		]);
		expect(names('blueberry')[0]).toBe('Blueberries, raw');
		expect(names('apple')[0]).toMatch(/^Apples, raw/);
	});

	it('ranks a name starting with the word above one that only contains it', () => {
		const rice = names('rice');
		expect(rice.indexOf('Rice, white, long-grain, regular, raw, enriched')).toBe(0);
		expect(rice.indexOf('Crackers, rice')).toBe(-1);
		const pair = [
			{ name: 'Crackers, rice', own: false },
			{ name: 'Rice, white, long-grain, cooked', own: false }
		];
		expect(names('rice', pair)).toEqual(['Rice, white, long-grain, cooked', 'Crackers, rice']);
		expect(names('tomatoes raw').some((n) => n.startsWith('Tomatoes, red, ripe, raw'))).toBe(true);
		expect(names('broccoli raw')[0]).toBe('Broccoli, raw');
	});

	it('honours typed descriptors', () => {
		expect(names('cooked rice')[0]).toMatch(/^Rice, white, .*cooked/);
		expect(names('dried oregano')[0]).toBe('Spices, oregano, dried');
		expect(names('frozen peas')[0]).toMatch(/frozen/);
	});

	it('caps the results at the limit', () => {
		expect(names('chicken', usda, 3)).toHaveLength(3);
	});
});

describe('foods offered to AI matching', () => {
	const small = 'Tortillas, ready-to-bake or -fry, flour, without added calcium';
	const plain = { name: small, own: false, units: ['g', 'tortilla'] };
	const branded = { name: 'Mission Flour Tortillas, 8 inch', own: false, units: ['g'] };
	const mine = { name: 'My flour tortillas', own: true, units: ['g'] };
	const six = { quantity: 6, unit: null, name: 'flour tortillas' };
	const all = [plain, branded, mine];
	const named = (name: string, extra = {}) => ({ quantity: 1, unit: null, name, ...extra });

	it('leaves out shared foods that cannot weigh a count the usual one can', () => {
		expect(offerForRow(six, all)).toEqual([plain, mine]);
		expect(offerForRow({ ...six, unit: 'each' }, all)).toEqual([plain, mine]);
		// The user's own food usually ranks first, with or without a weight.
		expect(offerForRow(six, [mine, plain, branded])).toEqual([mine, plain]);
	});

	it('keeps every food for other amounts, sizes, forms and names that are not a common ingredient', () => {
		expect(offerForRow({ ...six, quantity: null }, all)).toEqual(all);
		expect(offerForRow({ ...six, unit: 'g' }, all)).toEqual(all);
		expect(offerForRow({ ...six, note: '10-inch' }, all)).toEqual(all);
		const each = { ...plain, units: ['g', 'each', 'large'] };
		expect(offerForRow({ ...six, name: 'large onions' }, [each, branded])).toHaveLength(2);
		expect(offerForRow({ ...six, name: 'mini bell peppers' }, [each, branded])).toHaveLength(2);
		for (const note of [
			'poached',
			'smoked',
			'toasted',
			'canned',
			'dried',
			'leftover',
			'zested',
			'juiced',
			'skin on',
			'whole wheat',
			'gluten-free',
			'or corn'
		])
			expect(offerForRow({ ...six, note }, all), note).toEqual(all);
		// A note about the dish says nothing about the food.
		expect(offerForRow({ ...six, note: 'for the sauce' }, all)).toEqual([plain, mine]);
		expect(offerForRow({ ...six, note: 'fried' }, all)).toEqual(all);
		expect(offerForRow({ ...six, line: '6 frozen flour tortillas' }, all)).toEqual(all);
		// The order does not matter, only which food is the usual one.
		expect(offerForRow(six, [branded, plain])).toEqual([plain]);
		const green = { name: 'Tomatoes, green, raw', own: false, units: ['g', 'each'] };
		const red = { name: COMMON_FOODS.tomato, own: false, units: ['g', 'cup'] };
		expect(offerForRow({ ...six, name: 'Roma tomatoes' }, [green, red])).toEqual([green, red]);
		expect(offerForRow({ ...six, name: 'tomatoes' }, [red, green])).toEqual([red, green]);
		expect(offerForRow(six, [])).toEqual([]);
	});

	it('never marks the usual food beside a word that asks for another one, whatever the unit', () => {
		const rice = { name: COMMON_FOODS.rice, own: false };
		const asks = ['cooked', 'canned', 'frozen', 'skin on', 'zest', 'juice', 'brown', '2%', '93/7'];
		for (const unit of [null, '', 'cup', 'g', 'each', 'handfuls', 'glass', 'bag', 'can']) {
			for (const ask of asks) {
				expect(isUsualFood(named('rice', { unit, note: ask }), rice), `${unit} ${ask}`).toBe(false);
				const line = `2 ${unit ?? ''} ${ask} rice`;
				expect(isUsualFood(named('rice', { unit, line }), rice), line).toBe(false);
			}
			if (unit === 'can') continue;
			const line = `• 2 ${unit ?? ''} rice, for serving`;
			expect(isUsualFood(named('rice', { unit, line }), rice), line).toBe(true);
		}
		const carrot = { name: COMMON_FOODS.carrot, own: false };
		expect(isUsualFood(named('carrots', { note: 'grated' }), carrot)).toBe(true);
		const oil = { name: COMMON_FOODS['olive oil'], own: false };
		expect(isUsualFood(named('olive oil', { note: 'for drizzling' }), oil)).toBe(true);
	});

	it('knows the usual food for a common name', () => {
		expect(isUsualFood(named('flour tortillas'), plain)).toBe(true);
		expect(isUsualFood(named('flour tortillas'), branded)).toBe(false);
		expect(isUsualFood(named('flour tortillas'), { ...plain, own: true })).toBe(false);
		expect(isUsualFood(named(''), plain)).toBe(false);
		expect(isUsualFood(named('flour tortillas, warmed'), plain)).toBe(true);
		expect(isUsualFood(named('flour tortillas (whole wheat)'), plain)).toBe(false);
		expect(isUsualFood(named('flour tortillas', { line: '6 | 12 Flour Tortillas' }), plain)).toBe(
			true
		);
		const whole = { name: COMMON_FOODS.milk, own: false };
		expect(isUsualFood(named('milk'), whole)).toBe(true);
		expect(isUsualFood(named('2% milk'), whole)).toBe(false);
		expect(isUsualFood(named('1% milk'), whole)).toBe(false);
		expect(isUsualFood(named('milk (2%)', { unit: 'cup' }), whole)).toBe(false);
		expect(isUsualFood(named('milk', { note: '2%' }), whole)).toBe(false);
		expect(isUsualFood(named('milk', { unit: 'cup', line: '1 1/2 cups milk' }), whole)).toBe(true);
		const cream = { name: COMMON_FOODS['half half'], own: false };
		expect(isUsualFood(named('half-and-half'), cream)).toBe(true);
		// Another form or part of the food is not its plain whole self.
		const tomato = { name: COMMON_FOODS.tomato, own: false };
		expect(isUsualFood(named('tomatoes', { note: 'diced' }), tomato)).toBe(true);
		expect(isUsualFood(named('crushed tomatoes'), tomato)).toBe(false);
		expect(isUsualFood(named('diced tomatoes', { unit: 'can' }), tomato)).toBe(false);
		const egg = { name: COMMON_FOODS.egg, own: false };
		expect(isUsualFood(named('eggs', { note: 'hard-boiled' }), egg)).toBe(false);
		expect(isUsualFood(named('eggs', { note: 'hardboiled' }), egg)).toBe(false);
		expect(isUsualFood(named('large eggs'), egg)).toBe(true);
		expect(isUsualFood(named('eggs', { note: 'white only' }), egg)).toBe(false);
		// Any other word in the name may ask for another food.
		const pasta = { name: COMMON_FOODS.pasta, own: false };
		expect(isUsualFood(named('fresh pasta', { unit: 'oz' }), pasta)).toBe(false);
		const pepper = { name: COMMON_FOODS['bell pepper'], own: false };
		expect(isUsualFood(named('yellow bell peppers'), pepper)).toBe(false);
		const beef = { name: COMMON_FOODS['ground beef'], own: false };
		const lb = (extra = {}) => named('ground beef', { unit: 'lb', ...extra });
		expect(isUsualFood(lb({ line: '1 1/2 lb ground beef' }), beef)).toBe(true);
		expect(isUsualFood(lb({ line: '1 lb ground beef, 93/7', note: '93/7' }), beef)).toBe(false);
		expect(isUsualFood(lb({ line: '1 lb 93/7 ground beef' }), beef)).toBe(false);
		expect(isUsualFood(lb({ line: '93/7 ground beef' }), beef)).toBe(false);
		expect(isUsualFood(named('ground beef (85/15)', { unit: 'lb' }), beef)).toBe(false);
		// Units written against the number or as two words.
		expect(isUsualFood(named('milk', { unit: 'ml', line: '500ml milk' }), whole)).toBe(true);
		expect(isUsualFood(named('milk', { unit: 'fl oz', line: '8 fl oz milk' }), whole)).toBe(true);
		expect(isUsualFood(named('milk', { unit: 'cup', line: '1 cup 2% milk' }), whole)).toBe(false);
		expect(isUsualFood(named('milk', { line: '2% milk' }), whole)).toBe(false);
		// Unless the common name itself holds it.
		const yeast = { name: COMMON_FOODS['active dry yeast'], own: false };
		expect(isUsualFood(named('active dry yeast', { line: '1 active dry yeast' }), yeast)).toBe(
			true
		);
		const lemon = { name: COMMON_FOODS.lemon, own: false };
		expect(isUsualFood(named('lemon', { note: 'zested' }), lemon)).toBe(false);
		expect(isUsualFood(named('2% milk'), { name: COMMON_FOODS['2% milk'], own: false })).toBe(true);
	});
});
