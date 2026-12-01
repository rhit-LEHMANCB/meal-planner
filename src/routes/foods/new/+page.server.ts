import { fail, redirect } from '@sveltejs/kit';
import { EMPTY_FOOD_FORM, parseFoodForm } from '$lib/domain/food-form';
import { requireUserId } from '$lib/server/auth';
import { getFoodStore } from '$lib/server/foods';

export const load = ({ locals }) => {
	requireUserId(locals);
	return { values: EMPTY_FOOD_FORM };
};

export const actions = {
	default: async ({ locals, request }) => {
		const userId = requireUserId(locals);
		const parsed = parseFoodForm(await request.formData());
		if (!parsed.ok) return fail(400, { errors: parsed.errors, values: parsed.values });
		const id = await getFoodStore().create(userId, parsed.value);
		throw redirect(303, `/foods/${id}`);
	}
};
