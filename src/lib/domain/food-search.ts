// Food search: turns a typed query into a plan the database can narrow by, then ranks what it
// returns. Pure, so the ranking can be checked against the USDA names without a database.
import { searchStem, singular, STOP_WORDS } from './food-match';
import { normalizeUnit } from './ingredient-line';
import { rowConverts } from './nutrition';
import { namesOwnSize, type WrittenAmount } from './written-weight';

/** A query word: its singular form (for exact matches) and its stem (for substring matches). */
export interface QueryWord {
	singular: string;
	stem: string;
}

export interface SearchPlan {
	/** Words a food must contain (a full match), or at least some of (a partial match). */
	core: QueryWord[];
	/** Core words a partial match may rest on: specific, and at least three letters. */
	anchors: QueryWord[];
	/** A spice blend or seasoning: a partial match must be one too, not a single spice. */
	seasoning: boolean;
	/** Descriptors ("kosher", "ground", "fresh"): never required, but a food containing them ranks higher. */
	soft: QueryWord[];
	/** Exact names of shared foods that a common ingredient means ("kosher salt" → "Salt, table"). */
	aliases: string[];
}

/** How a food matched: an alias of the query, every core word, or only some of them. */
export type MatchKind = 'alias' | 'full' | 'partial';

/** Words that describe an ingredient rather than name it. Optional when searching, never ignored. */
const SOFT_WORDS = new Set([
	...STOP_WORDS,
	'kosher',
	'sea',
	'coarse',
	'flaky',
	'ground',
	'ripe',
	'boneless',
	'skinless',
	'virgin',
	'pure',
	'plain',
	'unsalted',
	'salted',
	'raw',
	'red',
	'white',
	'green',
	'baby',
	'clove',
	'leaf',
	'stalk',
	'sprig',
	'head',
	'bunch',
	'cold',
	'warm',
	'hot',
	'cooked',
	'uncooked',
	'dry',
	'dried',
	'canned',
	'frozen',
	'store',
	'bought',
	'homemade',
	'good',
	'quality',
	'favorite',
	'whole'
]);

/**
 * Words that only say an ingredient is a mixture. Sharing one says nothing about being the same
 * food ("Southwest spice blend" is not "Syrups, table blends"), so no partial match rests on them.
 */
const GENERIC_WORDS = new Set([
	'blend',
	'mix',
	'mixture',
	'seasoning',
	'spice',
	'rub',
	'herb',
	'herbe'
]);

/** What a spice mixture comes in or as: says nothing about the food ("five spice powder"). */
const PACKET_WORDS = new Set([
	'packet',
	'pack',
	'package',
	'pouch',
	'sachet',
	'envelope',
	'jar',
	'powder'
]);

/** Words that name a mixture of spices on their own. */
const SEASONING = new Set(['seasoning', 'spice', 'rub']);

/** Whether a query names a mixture of spices: "spice blend", "taco seasoning", "five spice". */
const isSeasoningQuery = (typed: string[]): boolean => {
	const list = typed.filter((w) => !PACKET_WORDS.has(w));
	const last = list.at(-1) ?? '';
	if (SEASONING.has(last) || last === 'herb') return true;
	const herbs = list.some((w) => w === 'herb' || w === 'herbe');
	if (herbs && list.includes('provence')) return true;
	const before = list.at(-2) ?? '';
	return ['blend', 'mix', 'mixture'].includes(last) && (herbs || SEASONING.has(before));
};

/**
 * Common ingredients whose plain USDA food the name alone does not find or rank first. Keys are
 * query words in singular form, in the order typed. Values are exact shared food names (checked
 * against the seed by the spec).
 */
export const COMMON_FOODS: Record<string, string> = {
	salt: 'Salt, table',
	'kosher salt': 'Salt, table',
	'sea salt': 'Salt, table',
	'table salt': 'Salt, table',
	'black pepper': 'Spices, pepper, black',
	'ground black pepper': 'Spices, pepper, black',
	'black peppercorn': 'Spices, pepper, black',
	'salt pepper': 'Salt, table',
	coriander: 'Spices, coriander seed',
	'ground coriander': 'Spices, coriander seed',
	cilantro: 'Coriander (cilantro) leaves, raw',
	'fresh cilantro': 'Coriander (cilantro) leaves, raw',
	milk: 'Milk, whole, 3.25% milkfat, with added vitamin D',
	'whole milk': 'Milk, whole, 3.25% milkfat, with added vitamin D',
	'skim milk': 'Milk, nonfat, fluid, with added vitamin A and vitamin D (fat free or skim)',
	'2% milk': 'Milk, reduced fat, fluid, 2% milkfat, with added vitamin A and vitamin D',
	egg: 'Egg, whole, raw, fresh',
	'large egg': 'Egg, whole, raw, fresh',
	'whole egg': 'Egg, whole, raw, fresh',
	'egg white': 'Egg, white, raw, fresh',
	'egg yolk': 'Egg, yolk, raw, fresh',
	butter: 'Butter, salted',
	'unsalted butter': 'Butter, without salt',
	rice: 'Rice, white, long-grain, regular, raw, enriched',
	'white rice': 'Rice, white, long-grain, regular, raw, enriched',
	'long grain rice': 'Rice, white, long-grain, regular, raw, enriched',
	'long grain white rice': 'Rice, white, long-grain, regular, raw, enriched',
	'brown rice':
		"Rice, brown, long-grain, raw (Includes foods for USDA's Food Distribution Program)",
	flour: 'Wheat flour, white, all-purpose, enriched, bleached',
	'all purpose flour': 'Wheat flour, white, all-purpose, enriched, bleached',
	'plain flour': 'Wheat flour, white, all-purpose, enriched, bleached',
	'white flour': 'Wheat flour, white, all-purpose, enriched, bleached',
	'bread flour': 'Wheat flour, white, bread, enriched',
	'whole wheat flour': 'Wheat flour, whole-grain, soft wheat',
	sugar: 'Sugars, granulated',
	'white sugar': 'Sugars, granulated',
	'granulated sugar': 'Sugars, granulated',
	'cane sugar': 'Sugars, granulated',
	'brown sugar': 'Sugars, brown',
	'light brown sugar': 'Sugars, brown',
	'dark brown sugar': 'Sugars, brown',
	'powdered sugar': 'Sugars, powdered',
	'icing sugar': 'Sugars, powdered',
	'confectioner sugar': 'Sugars, powdered',
	spaghetti: 'Pasta, dry, enriched',
	pasta: 'Pasta, dry, enriched',
	penne: 'Pasta, dry, enriched',
	linguine: 'Pasta, dry, enriched',
	fettuccine: 'Pasta, dry, enriched',
	rigatoni: 'Pasta, dry, enriched',
	macaroni: 'Pasta, dry, enriched',
	'elbow macaroni': 'Pasta, dry, enriched',
	'olive oil': 'Oil, olive, salad or cooking',
	'extra virgin olive oil': 'Oil, olive, salad or cooking',
	'vegetable oil': 'Oil, soybean, salad or cooking',
	'cooking oil': 'Oil, soybean, salad or cooking',
	'canola oil': 'Oil, canola',
	// The 6 inch size (32 g each); the other flour tortillas are 8 inch.
	'flour tortilla': 'Tortillas, ready-to-bake or -fry, flour, without added calcium',
	'corn tortilla': 'Tortillas, ready-to-bake or -fry, corn',
	'chicken breast': 'Chicken, broiler or fryers, breast, skinless, boneless, meat only, raw',
	'boneless skinless chicken breast':
		'Chicken, broiler or fryers, breast, skinless, boneless, meat only, raw',
	'ground beef': 'Beef, ground, 80% lean meat / 20% fat, raw',
	'lean ground beef': 'Beef, ground, 90% lean meat / 10% fat, raw',
	'ground turkey': 'Turkey, Ground, raw',
	'ground pork': 'Pork, fresh, ground, raw',
	bacon: 'Pork, cured, bacon, unprepared',
	'heavy cream': 'Cream, fluid, heavy whipping',
	'heavy whipping cream': 'Cream, fluid, heavy whipping',
	'whipping cream': 'Cream, fluid, heavy whipping',
	'half half': 'Cream, fluid, half and half',
	'sour cream': 'Cream, sour, cultured',
	'cream cheese': 'Cheese, cream',
	'baking powder': 'Leavening agents, baking powder, double-acting, sodium aluminum sulfate',
	'baking soda': 'Leavening agents, baking soda',
	yeast: "Leavening agents, yeast, baker's, active dry",
	'active dry yeast': "Leavening agents, yeast, baker's, active dry",
	garlic: 'Garlic, raw',
	'garlic clove': 'Garlic, raw',
	onion: 'Onions, raw',
	'yellow onion': 'Onions, raw',
	'white onion': 'Onions, raw',
	'red onion': 'Onions, raw',
	'green onion': 'Onions, spring or scallions (includes tops and bulb), raw',
	scallion: 'Onions, spring or scallions (includes tops and bulb), raw',
	tomato: 'Tomatoes, red, ripe, raw, year round average',
	potato: 'Potatoes, flesh and skin, raw',
	'russet potato':
		"Potatoes, russet, flesh and skin, raw (Includes foods for USDA's Food Distribution Program)",
	'bell pepper': 'Peppers, sweet, green, raw',
	'green bell pepper': 'Peppers, sweet, green, raw',
	'red bell pepper': 'Peppers, sweet, red, raw',
	'red pepper flake': 'Spices, pepper, red or cayenne',
	'crushed red pepper': 'Spices, pepper, red or cayenne',
	'cayenne pepper': 'Spices, pepper, red or cayenne',
	lemon: 'Lemons, raw, without peel',
	lime: 'Limes, raw',
	'chicken broth': 'Soup, chicken broth, ready-to-serve',
	'chicken stock': 'Soup, stock, chicken, home-prepared',
	'beef broth': 'Soup, beef broth, cubed, prepared with water',
	'beef stock': 'Soup, stock, beef, home-prepared',
	'vegetable broth': 'Soup, vegetable broth, ready to serve',
	'vegetable stock': 'Soup, vegetable broth, ready to serve',
	cheddar: "Cheese, cheddar (Includes foods for USDA's Food Distribution Program)",
	'cheddar cheese': "Cheese, cheddar (Includes foods for USDA's Food Distribution Program)",
	'sharp cheddar': "Cheese, cheddar (Includes foods for USDA's Food Distribution Program)",
	parmesan: 'Cheese, parmesan, grated',
	'parmesan cheese': 'Cheese, parmesan, grated',
	mozzarella: 'Cheese, mozzarella, whole milk',
	'mozzarella cheese': 'Cheese, mozzarella, whole milk',
	oat: 'Cereals, oats, regular and quick, not fortified, dry',
	'rolled oat': 'Cereals, oats, regular and quick, not fortified, dry',
	'old fashioned oat': 'Cereals, oats, regular and quick, not fortified, dry',
	water: 'Beverages, water, tap, drinking',
	mayonnaise: 'Salad dressing, mayonnaise, regular',
	mayo: 'Salad dressing, mayonnaise, regular',
	'peanut butter': 'Peanut butter, smooth style, without salt',
	'soy sauce': 'Soy sauce made from soy and wheat (shoyu)',
	carrot: 'Carrots, raw',
	celery: 'Celery, raw',
	banana: 'Bananas, raw',
	apple: "Apples, raw, with skin (Includes foods for USDA's Food Distribution Program)",
	ginger: 'Ginger root, raw',
	'fresh ginger': 'Ginger root, raw',
	'ground ginger': 'Spices, ginger, ground',
	cinnamon: 'Spices, cinnamon, ground',
	'ground cinnamon': 'Spices, cinnamon, ground',
	cumin: 'Spices, cumin seed',
	'ground cumin': 'Spices, cumin seed',
	vanilla: 'Vanilla extract',
	'cherry tomato': 'Tomatoes, red, ripe, raw, year round average',
	'grape tomato': 'Tomatoes, red, ripe, raw, year round average',
	avocado: 'Avocados, raw, all commercial varieties',
	mushroom: 'Mushrooms, white, raw',
	'white mushroom': 'Mushrooms, white, raw',
	'button mushroom': 'Mushrooms, white, raw',
	corn: 'Corn, sweet, yellow, raw',
	'corn kernel': 'Corn, sweet, yellow, raw',
	salmon: 'Fish, salmon, Atlantic, farmed, raw',
	'salmon fillet': 'Fish, salmon, Atlantic, farmed, raw',
	bread: 'Bread, white, commercially prepared (includes soft bread crumbs)',
	'white bread': 'Bread, white, commercially prepared (includes soft bread crumbs)',
	breadcrumb: 'Bread, crumbs, dry, grated, plain',
	'bread crumb': 'Bread, crumbs, dry, grated, plain',
	'panko bread crumb': 'Bread, crumbs, dry, grated, plain',
	panko: 'Bread, crumbs, dry, grated, plain',
	lettuce: 'Lettuce, green leaf, raw',
	'romaine lettuce': 'Lettuce, cos or romaine, raw',
	zucchini: 'Squash, summer, zucchini, includes skin, raw',
	mustard: 'Mustard, prepared, yellow',
	'yellow mustard': 'Mustard, prepared, yellow',
	'dijon mustard': 'Mustard, prepared, yellow',
	tofu: 'Tofu, raw, firm, prepared with calcium sulfate',
	'firm tofu': 'Tofu, raw, firm, prepared with calcium sulfate',
	'extra firm tofu': 'Tofu, extra firm, prepared with nigari',
	yogurt: 'Yogurt, plain, whole milk',
	'plain yogurt': 'Yogurt, plain, whole milk',
	'greek yogurt': 'Yogurt, Greek, plain, whole milk',
	'plain greek yogurt': 'Yogurt, Greek, plain, whole milk',
	'chicken thigh': 'Chicken, broilers or fryers, dark meat, thigh, meat only, raw',
	'boneless skinless chicken thigh':
		'Chicken, broilers or fryers, dark meat, thigh, meat only, raw',
	walnut: 'Nuts, walnuts, english',
	'vanilla extract': 'Vanilla extract'
};

/** Leading name parts that only say what kind of food follows ("Spices, cumin seed"). */
const CATEGORIES = new Set([
	'spices',
	'cheese',
	'nuts',
	'seeds',
	'fish',
	'crustaceans',
	'mollusks',
	'beverages',
	'leavening agents',
	'cereals',
	'alcoholic beverage',
	'game meat',
	'cereals ready-to-eat'
]);

/** Words in a food's name that suggest its plain form. */
const PLAIN = new Set(['raw', 'plain', 'fresh']);

/** Words in a food's name that say nothing against it ("Garlic, raw"). */
const NEUTRAL = new Set([
	'raw',
	'fresh',
	'and',
	'or',
	'with',
	'all',
	'types',
	'type',
	'plain',
	'regular',
	'whole',
	'commercial',
	'varieties',
	'variety',
	'of',
	'in',
	'includes',
	'mature',
	'seeds',
	'year',
	'round',
	'average',
	'meat',
	'only',
	'fluid',
	'enriched'
]);

/** Words for a processed form or a special variant: a food with them ranks lower unless typed. */
const PROCESSED = new Set([
	'cooked',
	'boiled',
	'canned',
	'frozen',
	'fried',
	'dried',
	'dehydrated',
	'roasted',
	'baked',
	'broiled',
	'braised',
	'stewed',
	'microwaved',
	'steamed',
	'grilled',
	'sauteed',
	'simmered',
	'prepared',
	'babyfood',
	'toddler',
	'infant',
	'mix',
	'imitation',
	'substitute',
	'flavored',
	'sweetened',
	'concentrate',
	'powder',
	'restaurant',
	'nonfat',
	'lowfat',
	'reduced',
	'light',
	'low',
	'free',
	'unenriched',
	'drained',
	'pickled',
	'candied',
	'solids',
	'liquids',
	'sandwich',
	'dressing',
	'sauce',
	'soup',
	'juice',
	'stuffed',
	'breaded',
	'battered',
	'spread',
	'diet',
	'calorie',
	'sodium',
	'skim',
	'baby',
	'seasoned',
	'glazed',
	'fortified'
]);

/** Splits text into lowercase words of letters, digits or "%". */
const words = (text: string): string[] =>
	text
		.toLowerCase()
		.split(/[^\p{L}\p{N}%]+/u)
		.filter(Boolean);

const queryWord = (word: string): QueryWord => ({
	singular: singular(word),
	stem: searchStem(word)
});

/**
 * Plans a search: words are core (must match) or soft (descriptors, optional), and the whole query
 * may name a common ingredient with a known food. Null for a blank query.
 */
export const planSearch = (query: string): SearchPlan | null => {
	let typed = words(query);
	// Single letters only add noise, unless they are all there is.
	if (typed.some((w) => w.length > 1 || /\d/.test(w))) {
		typed = typed.filter((w) => w.length > 1 || /\d/.test(w));
	}
	if (typed.length === 0) return null;
	const isSoft = (w: string) => SOFT_WORDS.has(w) || SOFT_WORDS.has(singular(w));
	let core = typed.filter((w) => !isSoft(w));
	let soft = typed.filter(isSoft);
	if (core.length === 0) [core, soft] = [soft, []];
	const unique = (list: string[]) => [...new Set(list.map(singular))];
	// The query as typed, then without preparation and size words ("2 large eggs" → "egg").
	const alias = [typed, typed.filter((w) => !STOP_WORDS.has(w))]
		.map((list) => COMMON_FOODS[list.map(singular).join(' ')])
		.find((name) => name !== undefined);
	const aliases = alias ? [alias] : [];
	const byWord = (list: string[]) =>
		unique(list).map((s) => queryWord(list.find((w) => singular(w) === s) ?? s));
	const coreWords = byWord(core);
	const seasoning = isSeasoningQuery(core.map(singular));
	return {
		core: coreWords,
		anchors: coreWords.filter(
			(q) =>
				q.stem.length >= PARTIAL_MIN &&
				!GENERIC_WORDS.has(q.singular) &&
				!(seasoning && PACKET_WORDS.has(q.singular))
		),
		seasoning,
		soft: byWord(soft),
		aliases
	};
};

/** 3 = the same word, 2 = a word starting with it, 1 = inside a word, 0 = absent. */
const wordMatch = (q: QueryWord, word: string): number => {
	if (singular(word) === q.singular || word === q.stem) return 3;
	if (word.startsWith(q.stem)) return 2;
	return word.includes(q.stem) ? 1 : 0;
};

const bestMatch = (q: QueryWord, list: string[]) =>
	list.reduce((best, w) => Math.max(best, wordMatch(q, w)), 0);

interface Scored<T> {
	food: T;
	kind: MatchKind;
	confident: boolean;
	/** Its leading name part says it is a seasoning or spice mix. */
	isSeasoning: boolean;
	key: number[];
}

/** With `partial`, fewer full matches than this and partial matches fill in after them. */
export const PARTIAL_BELOW = 3;

/** Shortest query word a partial match can rest on. */
export const PARTIAL_MIN = 3;

/** Scores one food for a plan, or null when it does not match at all. */
const score = <T extends { name: string; own: boolean }>(
	plan: SearchPlan,
	food: T
): Scored<T> | null => {
	// The leading part names the food ("Milk" in "Milk, whole"); asides in parentheses do not count.
	const segments = food.name
		.replace(/\([^)]*\)?/g, ' ')
		.split(',')
		.map((s) => s.trim());
	const isCategory = CATEGORIES.has(segments[0].toLowerCase());
	const head = words(segments.slice(0, isCategory ? 2 : 1).join(' '));
	const all = words(food.name);
	const isSeasoning = (isCategory ? head.slice(1) : head).some((w) => SEASONING.has(singular(w)));

	const matches = plan.core.map((q) => bestMatch(q, all));
	const alias = !food.own && plan.aliases.includes(food.name);
	const full = matches.every((m) => m > 0);
	const startCount = matches.filter((m) => m >= 2).length;
	// A partial match needs a specific word ("it" or "blend" alone finds too much).
	const partialOk =
		plan.anchors.some((q) => bestMatch(q, all) >= 2) && (!plan.seasoning || isSeasoning);
	if (!alias && !full && !partialOk) return null;
	const kind: MatchKind = alias ? 'alias' : full ? 'full' : 'partial';

	// A whole word in the leading part counts more than a word that only starts with it.
	const headScore = plan.core.reduce((sum, q) => sum + Math.max(0, bestMatch(q, head) - 1), 0);
	const typed = [...plan.core, ...plan.soft];
	const isTyped = (w: string) => typed.some((q) => wordMatch(q, w) >= 2);
	const headExtras = head.filter(
		(w, i) => !(isCategory && i === 0) && !NEUTRAL.has(w) && !/\d/.test(w) && !isTyped(w)
	).length;
	const brand = /\b[A-Z][A-Z'&.]{2,}\b/.test(food.name.replace(/\(.*?\)/g, '')) ? 1 : 0;
	const processed = all.filter((w) => PROCESSED.has(w) && !isTyped(w)).length + brand;
	const soft = plan.soft.filter((q) => bestMatch(q, all) >= 2).length;
	const plain = all.filter((w) => PLAIN.has(w)).length > 0 ? 1 : 0;
	const exact = matches.filter((m) => m === 3).length;
	// The last word usually names the food ("cherry tomatoes"); it matters most in a partial match.
	const last = plan.core[plan.core.length - 1];
	const lastMatched = bestMatch(last, all) >= 2 ? 1 : 0;
	const confident =
		kind !== 'partial' || (bestMatch(last, head) === 3 && startCount * 2 >= plan.core.length);

	return {
		food,
		kind,
		confident,
		isSeasoning,
		// Compared in order, lower first.
		key: [
			// Own full matches, the alias, shared full matches, then partial matches by how well they match.
			kind === 'partial' ? 3 : food.own ? 0 : kind === 'alias' ? 1 : 2,
			-startCount,
			-lastMatched,
			-headScore,
			-soft,
			headExtras,
			processed,
			-plain,
			-exact,
			food.own ? 0 : 1,
			food.name.length
		]
	};
};

const compare = (a: number[], b: number[]) => {
	for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i];
	return 0;
};

export interface RankedFood<T> {
	food: T;
	kind: MatchKind;
	/**
	 * Good enough to suggest on its own: not a partial match, or a partial match on at least half
	 * the core words whose leading part is the query's last word ("greek kale" → "Kale, raw").
	 */
	confident: boolean;
}

/**
 * Ranks foods for a plan: own foods with every core word first, then a common ingredient's known
 * food, then shared foods with every core word, ranked by how much of the food's leading name part the query covers, typed
 * descriptors, fewer extra leading words, fewer processed or branded forms, plain forms, exact
 * words and shorter names. With `partial`, foods with only some core words follow when fewer than
 * three foods have them all, ranked by how well they match (own first only on a tie), so a weak
 * own match never hides a good shared food.
 */
export const rankFoods = <T extends { name: string; own: boolean }>(
	plan: SearchPlan,
	foods: T[],
	limit: number,
	{ partial = false }: { partial?: boolean } = {}
): RankedFood<T>[] => {
	const scored = foods
		.map((f) => score(plan, f))
		.filter((s): s is Scored<T> => s !== null)
		// "Chicken seasoning" is not rotisserie chicken with "original seasoning" in its name.
		.filter((s) => !partial || !plan.seasoning || s.food.own || s.isSeasoning)
		.sort((a, b) => compare(a.key, b.key) || (a.food.name < b.food.name ? -1 : 1));
	const complete = scored.filter((s) => s.kind !== 'partial');
	const kept = partial && complete.length < PARTIAL_BELOW ? scored : complete;
	return kept.slice(0, limit).map(({ food, kind, confident }) => ({ food, kind, confident }));
};

/**
 * Words that may stand beside a common ingredient's name without asking for another food: how the cook
 * cuts it, and what it is for. Any word not listed here ("canned", "whole wheat", "skin on", "zested")
 * may ask for a form, part or variety, so a new word costs only the hint and never a wrong food.
 */
const HARMLESS_WORDS = new Set(
	(
		'chopped diced sliced grated minced cubed halved quartered trimmed peeled cored seeded deseeded stemmed ' +
		'washed rinsed cut torn finely roughly coarsely thinly thickly freshly lightly into in pieces ' +
		'chunks wedges strips rounds slices cubes half beaten softened melted warmed at room temperature ' +
		'plus more extra to taste as needed optional about divided for the a an of and with small medium ' +
		'large sauce filling topping garnish garnishing serving marinade dressing salad drizzling brushing greasing frying'
	).split(' ')
);

/** Units a food is sold in already prepared: "1 can tomatoes" is not raw tomatoes. */
const CONTAINER_UNIT = /^(?:cans?|tins?|jars?|cartons?|bottles?|packages?|packets?|pouch(?:es)?)$/i;

const SIZE_WORDS = new Set(['small', 'medium', 'large']);

/** A lean to fat ratio: "93/7". */
const RATIO = /\b\d{2}\s*\/\s*\d{1,2}\b/;

/** "1 1/2", "200" of "200g", "6 | 12"; not a percentage ("2% milk"). */
const LEADING_AMOUNT = /^[\p{N}\s.,/|–-]+(?!%)/u;

type RowText = WrittenAmount & { line?: string };

/**
 * Whether a food is the plain one a row means: its name is exactly a common ingredient ("flour
 * tortillas", "2 large eggs"), and nothing else written on the row may ask for another food.
 */
export const isUsualFood = (row: RowText, food: { name: string; own: boolean }): boolean => {
	const unit = row.unit?.trim() ?? '';
	if (food.own || CONTAINER_UNIT.test(unit)) return false;
	const [head, ...tail] = (row.name ?? '').split(/[,(;]/);
	const name = words(head);
	const key = name.filter((w) => w !== 'and' && !SIZE_WORDS.has(w)).map(singular);
	if (!Object.hasOwn(COMMON_FOODS, key.join(' '))) return false;
	if (COMMON_FOODS[key.join(' ')] !== food.name) return false;
	if (RATIO.test([row.line, row.name, row.note].join(' '))) return false;
	// Numbers are fine only as the line's leading amount: "2%" names a variety.
	const line = (row.line ?? '').replace(/^[\s•*–-]+/, '').replace(LEADING_AMOUNT, ' ');
	const known = normalizeUnit(unit);
	const own = new Set([...name, ...words(unit)].map(singular));
	return words([line, ...tail, row.note].filter(Boolean).join(' ')).every(
		(w) =>
			HARMLESS_WORDS.has(w) ||
			own.has(singular(w)) ||
			// An unknown unit normalizes to null, and so does every ordinary word.
			(known !== null && normalizeUnit(w) === known)
	);
};

/**
 * The foods to offer AI matching for a row. When a bare count's usual food can weigh it ("6 flour
 * tortillas"), shared foods that cannot are left out, so the choice never costs the row its weight.
 * The user's own foods always stay, and so does every food when the row states its own size.
 */
export const offerForRow = <T extends { name: string; own: boolean; units: string[] }>(
	row: RowText,
	foods: T[]
): T[] => {
	const unit = row.unit?.trim();
	if (row.quantity === null || (unit && normalizeUnit(unit) !== 'each') || namesOwnSize(row))
		return foods;
	const weighs = (food: T) => rowConverts({ ...row, grams: null, gramsSource: null }, food.units);
	const usual = foods.find((f) => isUsualFood(row, f));
	return usual && weighs(usual) ? foods.filter((f) => f.own || weighs(f)) : foods;
};
