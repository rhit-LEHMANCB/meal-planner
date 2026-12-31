import { error, redirect } from '@sveltejs/kit';
import { parseMealForm } from '$lib/domain/meal-form';
import { requireUserId } from '$lib/server/auth';
import { mealFormFailure } from '$lib/server/meal-refusals';
import { getMealStore } from '$lib/server/meals';
import { getNutritionStore } from '$lib/server/nutrition';
import { getRecipeStore } from '$lib/server/recipes';

export const load = async ({ locals, params }) => {
	const userId = requireUserId(locals);
	const [meal, recipes] = await Promise.all([
		getMealStore().get(userId, params.id),
		getRecipeStore().list(userId)
	]);
	// Someone else's meal is indistinguishable from a missing one.
	if (!meal) throw error(404, 'Meal not found');
	const [option] = await getNutritionStore().mealOptions(userId, [meal]);
	return {
		meal: option,
		recipes: recipes
			.map(({ id, title }) => ({ id, title }))
			.sort((a, b) => a.title.localeCompare(b.title))
	};
};

export const actions = {
	save: async ({ locals, params, request }) => {
		const userId = requireUserId(locals);
		const store = getMealStore();
		// Checked first, so a foreign meal answers the same whatever the form holds.
		if (!(await store.exists(userId, params.id))) throw error(404, 'Meal not found');
		const form = parseMealForm(await request.formData());
		if (!form.ok) return mealFormFailure(400, form);
		const result = await store.update(userId, params.id, form.value);
		if (result.ok) throw redirect(303, '/meals');
		if (result.reason === 'bad_items') return mealFormFailure(400, result);
		throw error(404, 'Meal not found');
	},
	delete: async ({ locals, params }) => {
		const removed = await getMealStore().remove(requireUserId(locals), params.id);
		if (!removed) throw error(404, 'Meal not found');
		throw redirect(303, '/meals');
	}
};
