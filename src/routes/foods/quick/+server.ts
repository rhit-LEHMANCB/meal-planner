import { json } from '@sveltejs/kit';
import { parseFoodForm } from '$lib/domain/food-form';
import { requireUserId } from '$lib/server/auth';
import { getFoodStore, withNutrition } from '$lib/server/foods';

/**
 * Creates a food from the "New food" dialog (recipe food search, quick log) and returns it as a
 * search result with its numbers, so the caller can link or pick it. Under /foods, not the public
 * /api/*.
 */
export const POST = async ({ locals, request }) => {
	const userId = requireUserId(locals);
	const parsed = parseFoodForm(await request.formData());
	if (!parsed.ok) return json({ errors: parsed.errors }, { status: 400 });
	const store = getFoodStore();
	const id = await store.create(userId, parsed.value);
	const created = await store.get(userId, id);
	const [food] = await withNutrition(store, userId, created ? [created] : []);
	return json({ food });
};
