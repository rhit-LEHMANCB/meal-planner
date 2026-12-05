// Runs against a real Postgres: the Neon `dev` branch, through TEST_DATABASE_URL. Never production.
// Skipped when the variable is unset (CI does not set it).
import { afterAll, describe, expect, it } from 'vitest';
import { inArray, like } from 'drizzle-orm';
import { createDb } from './db';
import { foodUnits, foods } from './db/schema';
import { makeFoodStore, SEARCH_LIMIT } from './foods';

try {
	process.loadEnvFile('.env');
} catch {
	// No .env file: rely on the real environment.
}

const url = process.env.TEST_DATABASE_URL;
const run = `it-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const alice = `${run}-alice`;
const bob = `${run}-bob`;

const per100 = { kcalPer100g: 97, proteinPer100g: 9, carbsPer100g: 4, fatPer100g: 5 };

describe.skipIf(!url)('food store (Neon dev branch)', () => {
	const db = createDb(url ?? '');
	const store = makeFoodStore(db);

	afterAll(async () => {
		await db.delete(foods).where(inArray(foods.userId, [alice, bob]));
		// Shared test foods carry the run id in their name.
		await db.delete(foods).where(like(foods.name, `%${run}%`));
	});

	it('finds the user’s own custom food, ignoring case', async () => {
		const id = await store.create(alice, { name: `Greek yogurt ${run}`, ...per100 });
		const found = await store.search(alice, `YOGURT ${run}`);
		expect(found).toEqual([{ id, name: `Greek yogurt ${run}`, own: true, units: ['g'] }]);
		// Every word must match, in any order.
		expect((await store.search(alice, `${run} greek`)).map((f) => f.id)).toEqual([id]);
		expect(await store.search(alice, `${run} greek kale`)).toEqual([]);
		// Suggestions and AI candidates may fall back to foods with some of the words, after it.
		const partial = await store.search(alice, `${run} greek kale`, 8, { partial: true });
		expect(partial[0].id).toBe(id);
		expect(partial.slice(1).every((f) => /kale|greek/i.test(f.name))).toBe(true);
	});

	it('never shows another user’s custom food', async () => {
		const id = await store.create(alice, { name: `Granola ${run}`, ...per100 });
		expect(await store.search(bob, `granola ${run}`)).toEqual([]);
		expect(await store.get(bob, id)).toBeNull();
		expect(await store.get(alice, id)).not.toBeNull();
	});

	it('shows shared foods to everyone with their units, own foods first', async () => {
		const [shared] = await db
			.insert(foods)
			.values({
				name: `Apple ${run}`,
				source: 'usda',
				kcalPer100g: '52',
				proteinPer100g: '0.3',
				carbsPer100g: '14',
				fatPer100g: '0.2'
			})
			.returning({ id: foods.id });
		await db.insert(foodUnits).values({ foodId: shared.id, unit: 'each', grams: '182' });
		const own = await store.create(bob, { name: `Apple sauce ${run}`, ...per100 });

		const found = await store.search(bob, `apple ${run}`);
		const mine = found.filter((f) => f.name.includes(run));
		expect(mine.map((f) => f.id)).toEqual([own, shared.id]);
		expect(mine[1]).toMatchObject({ own: false, units: ['g', 'each'] });
		expect((await store.get(alice, shared.id))?.units).toEqual(['g', 'each']);
	});

	it('treats LIKE wildcards literally and caps results', async () => {
		expect(await store.search(alice, '%')).toEqual(expect.any(Array));
		expect((await store.search(alice, '%')).every((f) => f.name.includes('%'))).toBe(true);
		await Promise.all(
			Array.from({ length: SEARCH_LIMIT + 3 }, (_, i) =>
				store.create(alice, { name: `Bulk ${run} ${i}`, ...per100 })
			)
		);
		expect(await store.search(alice, `bulk ${run}`)).toHaveLength(SEARCH_LIMIT);
	});

	it('matches plurals and ranks names that start with the first word (USDA seed)', async () => {
		const eggs = await store.search(alice, 'eggs');
		expect(eggs[0].name).toBe('Egg, whole, raw, fresh');
		const rice = await store.search(alice, 'rice');
		expect(rice[0].name.toLowerCase().startsWith('rice')).toBe(true);
		const tomatoes = await store.search(alice, 'tomatoes raw');
		expect(tomatoes.some((f) => f.name.startsWith('Tomatoes, red, ripe, raw'))).toBe(true);
	});

	it('finds plain foods for common ingredients (issue 57, USDA seed)', async () => {
		const top = async (query: string) => (await store.search(alice, query, 8))[0]?.name;
		expect(await top('whole milk')).toBe('Milk, whole, 3.25% milkfat, with added vitamin D');
		expect(await top('kosher salt')).toBe('Salt, table');
		expect(await top('ground coriander')).toBe('Spices, coriander seed');
		expect(await top('ripe avocados')).toBe('Avocados, raw, all commercial varieties');
		expect(await top('spaghetti')).toBe('Pasta, dry, enriched');
		expect(await top('olive oil')).toBe('Oil, olive, salad or cooking');
	});

	it('keeps own foods first and never shows another user’s food', async () => {
		const own = await store.create(bob, { name: `Salt flakes ${run}`, ...per100 });
		expect((await store.search(bob, 'kosher salt'))[0].id).toBe(own);
		expect((await store.search(alice, 'kosher salt')).some((f) => f.id === own)).toBe(false);
		// A common ingredient's shared food comes right after.
		expect((await store.search(bob, 'kosher salt'))[1].name).toBe('Salt, table');
	});

	it('suggests the best food for ingredient names', async () => {
		const [onion, nothing, blank, salt, weak, avocado, spaghetti, parsley] = await store.suggest(
			alice,
			[
				'1 yellow onion, diced',
				`zzz ${run}`,
				'chopped',
				'kosher salt',
				'vanilla bean paste',
				'medium ripe avocados',
				'200 g spaghetti',
				'italian parsley'
			]
		);
		expect(onion?.name).toBe('Onions, raw');
		expect(nothing).toBeNull();
		expect(blank).toBeNull();
		expect(salt?.name).toBe('Salt, table');
		// Only a partial match ("paste"): not suggested.
		expect(weak).toBeNull();
		expect(avocado?.name).toBe('Avocados, raw, all commercial varieties');
		expect(spaghetti?.name).toBe('Pasta, dry, enriched');
		// No food has both words: falls back to the last one.
		expect(parsley?.name).toBe('Parsley, fresh');
	});

	it('offers AI candidates with plain foods first, without a partial own food when enough match fully', async () => {
		const candidates = (query: string) => store.search(bob, query, 8, { partial: true });
		expect((await candidates('whole milk'))[0].name).toBe(
			'Milk, whole, 3.25% milkfat, with added vitamin D'
		);
		const tapenade = await store.create(bob, { name: `Olive tapenade ${run}`, ...per100 });
		const olive = await candidates('olive oil');
		expect(olive[0].name).toBe('Oil, olive, salad or cooking');
		expect(olive.some((f) => f.id === tapenade)).toBe(false);
		expect((await store.suggest(bob, ['olive oil']))[0]?.name).toBe('Oil, olive, salad or cooking');
	});

	it('returns nutrition and unit weights only for visible foods', async () => {
		const own = await store.create(alice, { name: `Nutri ${run}`, ...per100 });
		const [broccoli] = await store.search(alice, 'broccoli raw');
		const map = await store.nutritionFor(alice, [own, broccoli.id, 'not-a-uuid']);
		expect(map.get(own)).toMatchObject({
			id: own,
			kcalPer100g: 97,
			proteinPer100g: 9,
			carbsPer100g: 4,
			fatPer100g: 5,
			units: {}
		});
		expect(map.get(broccoli.id)?.kcalPer100g).toBeGreaterThan(0);
		expect((await store.nutritionFor(bob, [own])).size).toBe(0);
	});

	it('caps a search at the limit asked for', async () => {
		expect((await store.search(alice, 'rice', 3)).length).toBe(3);
		expect((await store.search(alice, 'rice', 500)).length).toBeLessThanOrEqual(SEARCH_LIMIT);
	});

	it('returns nothing for a blank query or a malformed id', async () => {
		expect(await store.search(alice, '   ')).toEqual([]);
		expect(await store.get(alice, 'not-a-uuid')).toBeNull();
	});
});
