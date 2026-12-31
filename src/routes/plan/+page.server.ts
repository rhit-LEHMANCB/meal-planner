import { fail, redirect } from '@sveltejs/kit';
import { formatServings } from '$lib/domain/format';
import { dayTotals } from '$lib/domain/nutrition';
import { parseAddMealForm, parseSaveSlotForm } from '$lib/domain/meal-form';
import { itemsFromEntries, MEAL_LIMITS } from '$lib/domain/meals';
import { isIsoDate, mondayOf, parseWeekParam, todayIso, weekDays } from '$lib/domain/plan';
import {
	parseCookForm,
	parseEntryUpdate,
	parseFoodForm,
	parseLeftoverForm
} from '$lib/domain/plan-form';
import { requireUserId } from '$lib/server/auth';
import { itemProblem, TOO_MANY_MEALS } from '$lib/server/meal-refusals';
import { getMealStore } from '$lib/server/meals';
import { getNutritionStore } from '$lib/server/nutrition';
import { getPlanStore, type PlanResult } from '$lib/server/plan';
import { getRecipeStore } from '$lib/server/recipes';

export const load = async ({ locals, url }) => {
	const userId = requireUserId(locals);
	const today = todayIso();
	const week = url.searchParams.get('week');
	const { monday, redirect: canonical } = parseWeekParam(week, today);
	if (canonical) throw redirect(307, `/plan?week=${monday}`);

	const plan = getPlanStore();
	const [entries, recipes, batches, meals] = await Promise.all([
		plan.getWeek(userId, monday),
		getRecipeStore().list(userId),
		plan.listBatches(userId, today),
		getMealStore().list(userId)
	]);
	const days = weekDays(monday);
	const nutrition = getNutritionStore();
	const [planned, mealOptions] = await Promise.all([
		nutrition.plannedNutrition(userId, entries),
		nutrition.mealOptions(userId, meals)
	]);
	const dayKcal = Object.fromEntries(
		dayTotals(days, planned, [])
			.filter((d) => d.hasEntries)
			.map((d) => [d.date, { kcal: d.total.kcal, partial: d.partial }])
	);

	return {
		monday,
		days,
		dayKcal,
		today,
		/** False when the week came from the server's (UTC) date, so the browser may correct it. */
		explicitWeek: isIsoDate(week),
		entries,
		recipes: recipes
			.map(({ id, title, servings }) => ({ id, title, servings }))
			.sort((a, b) => a.title.localeCompare(b.title)),
		batches: batches.filter((b) => b.state === 'fridge'),
		meals: mealOptions
	};
};

const NOT_FOUND = 'That is no longer on your plan or shelf. Refresh the page and try again.';

/** Turns a store refusal into the field errors the Add dialog shows. */
const refusal = (action: string, result: Exclude<PlanResult<unknown>, { ok: true }>) => {
	switch (result.reason) {
		case 'not_found':
			return fail(404, { action, errors: { form: NOT_FOUND } });
		case 'before_cook':
			return fail(400, { action, errors: { batchId: 'Leftovers must come after the cook.' } });
		case 'not_enough':
			return fail(409, {
				action,
				errors: {
					servings:
						result.free === 0
							? 'No servings are free in this batch.'
							: `Only ${formatServings(result.free)} ${result.free === 1 ? 'is' : 'are'} free.`
				}
			});
		case 'below_drawn':
			return fail(409, {
				action,
				errors: {
					cooked: `${formatServings(result.drawn)} ${result.drawn === 1 ? 'is' : 'are'} already planned as leftovers. Cook at least that many more than you eat.`
				}
			});
		case 'bad_unit':
			return fail(400, { action, errors: { unit: 'Choose a unit this food has.' } });
		case 'gone':
			return fail(409, { action, errors: { form: 'That batch was thrown out.' } });
		case 'changed':
			return fail(409, {
				action,
				errors: { form: 'This entry changed in the meantime. Refresh the page and try again.' }
			});
		case 'has_leftovers':
			return fail(409, { action, errors: {}, draws: result.draws });
	}
};

export const actions = {
	addCook: async ({ locals, request }) => {
		const userId = requireUserId(locals);
		const parsed = parseCookForm(await request.formData());
		if (!parsed.ok) return fail(400, { action: 'addCook', errors: parsed.errors });
		const result = await getPlanStore().addCook(userId, parsed.value);
		return result.ok ? { action: 'addCook', ok: true } : refusal('addCook', result);
	},

	addLeftover: async ({ locals, request }) => {
		const userId = requireUserId(locals);
		const parsed = parseLeftoverForm(await request.formData());
		if (!parsed.ok) return fail(400, { action: 'addLeftover', errors: parsed.errors });
		const result = await getPlanStore().addLeftover(userId, parsed.value);
		return result.ok ? { action: 'addLeftover', ok: true } : refusal('addLeftover', result);
	},

	/** Adds a food, creating it as the user's custom food in the same step when the form says so. */
	addFood: async ({ locals, request }) => {
		const userId = requireUserId(locals);
		const parsed = parseFoodForm(await request.formData());
		if (!parsed.ok) return fail(400, { action: 'addFood', errors: parsed.errors });
		const result = await getPlanStore().addFood(userId, parsed.value);
		return result.ok ? { action: 'addFood', ok: true } : refusal('addFood', result);
	},

	/** Adds every item of a saved meal to a slot, or none. */
	addMeal: async ({ locals, request }) => {
		const action = 'addMeal';
		const userId = requireUserId(locals);
		const parsed = parseAddMealForm(await request.formData());
		if (!parsed.ok) return fail(400, { action, errors: parsed.errors });
		const result = await getPlanStore().addMeal(userId, parsed.value);
		if (result.ok) return { action, ok: true };
		const refused = (status: number, mealId: string) =>
			fail(status, { action, errors: { mealId } });
		switch (result.reason) {
			case 'bad_unit':
				return refused(409, itemProblem(result.item, 'bad_unit'));
			case 'empty':
				return refused(409, 'That meal has no items left. Add some in My meals.');
			case 'not_found':
				return refused(404, 'That meal is no longer available. Pick another one.');
			case 'changed':
				return refused(
					409,
					'Your leftovers changed in the meantime. Nothing was added. Try again.'
				);
		}
	},

	/** Saves a slot's entries, as they are on the server, as a meal. */
	saveMeal: async ({ locals, request }) => {
		const action = 'saveMeal';
		const userId = requireUserId(locals);
		const parsed = parseSaveSlotForm(await request.formData());
		if (!parsed.ok) return fail(400, { action, errors: parsed.errors });
		const { date, slot, name } = parsed.value;
		const entries = (await getPlanStore().getWeek(userId, mondayOf(date))).filter(
			(e) => e.date === date && e.slot === slot
		);
		const refused = (status: number, form: string) => fail(status, { action, errors: { form } });
		const items = itemsFromEntries(entries);
		if (items.length === 0) return refused(409, 'This slot is empty now. Refresh the page.');
		if (items.length > MEAL_LIMITS.itemsMax)
			return refused(400, `A meal can have at most ${MEAL_LIMITS.itemsMax} items.`);
		const result = await getMealStore().create(userId, { name, items });
		if (result.ok) return { action, ok: true };
		if (result.reason === 'too_many') return refused(409, TOO_MANY_MEALS);
		// Items follow the entries one to one, so the first bad row names its entry.
		const bad = result.reason === 'bad_items' ? Number(Object.keys(result.itemErrors)[0]) : NaN;
		const title = entries[bad]?.title;
		return refused(
			409,
			title
				? `${title} cannot be saved with its current unit. Edit it on the plan and try again.`
				: 'This slot changed in the meantime. Refresh the page and try again.'
		);
	},

	updateEntry: async ({ locals, request }) => {
		const userId = requireUserId(locals);
		const parsed = parseEntryUpdate(await request.formData());
		if (!parsed.ok) return fail(400, { action: 'updateEntry', errors: parsed.errors });
		const result = await getPlanStore().updateEntry(
			userId,
			parsed.value.entryId,
			parsed.value.update
		);
		return result.ok ? { action: 'updateEntry', ok: true } : refusal('updateEntry', result);
	},

	/** Removes an entry. A cook with planned leftovers comes back with them unless `confirm=1`. */
	removeEntry: async ({ locals, request }) => {
		const userId = requireUserId(locals);
		const data = await request.formData();
		const entryId = String(data.get('entryId') ?? '');
		const result = await getPlanStore().removeEntry(userId, entryId, data.get('confirm') === '1');
		return result.ok ? { action: 'removeEntry', ok: true } : refusal('removeEntry', result);
	}
};
