import { error, fail, redirect } from '@sveltejs/kit';
import { foodToFormValues, parseFoodForm } from '$lib/domain/food-form';
import { requireUserId } from '$lib/server/auth';
import { getFoodStore } from '$lib/server/foods';

export const load = async ({ locals, params }) => {
	const store = getFoodStore();
	const userId = requireUserId(locals);
	const food = await store.getFull(userId, params.id);
	// Shared foods and other users' foods cannot be edited: both look missing here.
	if (!food || !food.own) throw error(404, 'Food not found');
	return {
		id: food.id,
		values: foodToFormValues(food),
		plannedEntries: (await store.usage(userId, food.id)).plannedEntries
	};
};

export const actions = {
	default: async ({ locals, params, request }) => {
		const userId = requireUserId(locals);
		const parsed = parseFoodForm(await request.formData());
		if (!parsed.ok) return fail(400, { errors: parsed.errors, values: parsed.values });
		const saved = await getFoodStore().update(userId, params.id, parsed.value);
		if (!saved) throw error(404, 'Food not found');
		throw redirect(303, `/foods/${params.id}`);
	}
};
