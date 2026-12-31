import { requireUserId } from '$lib/server/auth';
import { getMealStore } from '$lib/server/meals';
import { getNutritionStore } from '$lib/server/nutrition';

export const load = async ({ locals }) => {
	const userId = requireUserId(locals);
	return {
		meals: await getNutritionStore().mealOptions(userId, await getMealStore().list(userId))
	};
};
