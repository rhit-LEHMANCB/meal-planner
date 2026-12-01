import { error, redirect } from '@sveltejs/kit';
import { requireUserId } from '$lib/server/auth';
import { getFoodStore } from '$lib/server/foods';

export const load = async ({ locals, params }) => {
	const userId = requireUserId(locals);
	const store = getFoodStore();
	const food = await store.getFull(userId, params.id);
	// Another user's food is indistinguishable from a missing one.
	if (!food) throw error(404, 'Food not found');
	return { food, usage: food.own ? await store.usage(userId, food.id) : null };
};

export const actions = {
	/** Copies a visible food (usually a shared one) into the user's foods and opens it to edit. */
	copy: async ({ locals, params }) => {
		const id = await getFoodStore().copy(requireUserId(locals), params.id);
		if (!id) throw error(404, 'Food not found');
		throw redirect(303, `/foods/${id}/edit`);
	},
	delete: async ({ locals, params }) => {
		const removed = await getFoodStore().remove(requireUserId(locals), params.id);
		if (!removed) throw error(404, 'Food not found');
		throw redirect(303, '/foods');
	}
};
