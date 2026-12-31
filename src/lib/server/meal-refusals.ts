import { fail } from '@sveltejs/kit';
import type { MealFormErrors } from '$lib/domain/meal-form';
import { MEAL_LIMITS } from '$lib/domain/meals';

export const TOO_MANY_MEALS = `You have ${MEAL_LIMITS.mealsMax} saved meals, the most you can have. Delete one first.`;

/** A saved meal that cannot be used because of one item, naming it. */
export const itemProblem = (item: string, reason: 'not_found' | 'bad_unit' | 'too_large') =>
	reason === 'too_large'
		? `${item} is more than one log entry can hold. Nothing was added.`
		: reason === 'bad_unit'
			? `${item} no longer has the unit saved in this meal. Nothing was added. Fix the meal in My meals.`
			: `${item} is no longer available. Nothing was added. Fix the meal in My meals.`;

/** The saved meal form with errors at the name, the list and each row. */
export const mealFormFailure = (status: number, failure: Partial<MealFormErrors>) =>
	fail(status, { errors: failure.errors ?? {}, itemErrors: failure.itemErrors ?? {} });
