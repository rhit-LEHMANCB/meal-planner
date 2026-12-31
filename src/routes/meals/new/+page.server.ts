import { redirect } from '@sveltejs/kit';
import { parseMealForm } from '$lib/domain/meal-form';
import { requireUserId } from '$lib/server/auth';
import { mealFormFailure, TOO_MANY_MEALS } from '$lib/server/meal-refusals';
import { getMealStore } from '$lib/server/meals';
import { getRecipeStore } from '$lib/server/recipes';

export const load = async ({ locals }) => {
	const recipes = await getRecipeStore().list(requireUserId(locals));
	return {
		recipes: recipes
			.map(({ id, title }) => ({ id, title }))
			.sort((a, b) => a.title.localeCompare(b.title))
	};
};

export const actions = {
	save: async ({ locals, request }) => {
		const userId = requireUserId(locals);
		const form = parseMealForm(await request.formData());
		if (!form.ok) return mealFormFailure(400, form);
		const result = await getMealStore().create(userId, form.value);
		if (result.ok) throw redirect(303, '/meals');
		return result.reason === 'bad_items'
			? mealFormFailure(400, result)
			: mealFormFailure(409, { errors: { form: TOO_MANY_MEALS } });
	}
};
