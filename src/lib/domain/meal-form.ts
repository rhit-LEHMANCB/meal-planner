// Parses the saved meal forms. Pure. Items arrive as repeated fields, one value per row.
import { MEAL_LIMITS, type MealInput, type MealItemInput } from './meals';
import { isIsoDate, isSlot, type Slot } from './plan';
import { PLAN_LIMITS, type FormResult, type SlotTarget } from './plan-form';

export type MealItemField = 'item' | 'amount' | 'unit';
export type MealItemErrors = Record<number, Partial<Record<MealItemField, string>>>;

export interface MealFormErrors {
	/** Keyed by field: `name`, `items` or `form`. */
	errors: Record<string, string>;
	/** Keyed by row, from 0. */
	itemErrors: MealItemErrors;
}

export type MealFormResult = { ok: true; value: MealInput } | ({ ok: false } & MealFormErrors);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const ITEM_GONE = 'This is no longer available. Remove it or pick another one.';

export const isMealId = (value: string) => UUID.test(value);

const text = (data: FormData, key: string) => {
	const value = data.get(key);
	return typeof value === 'string' ? value.trim() : '';
};

const all = (data: FormData, key: string) =>
	data.getAll(key).map((v) => (typeof v === 'string' ? v.trim() : ''));

/** An error for the name, or null. */
const nameError = (name: string) =>
	!name
		? 'Enter a name.'
		: name.length > MEAL_LIMITS.nameMax
			? `The name must be ${MEAL_LIMITS.nameMax} characters or fewer.`
			: null;

export const parseMealForm = (data: FormData): MealFormResult => {
	const errors: Record<string, string> = {};
	const itemErrors: MealItemErrors = {};
	const name = text(data, 'name');
	const badName = nameError(name);
	if (badName) errors.name = badName;

	const kinds = all(data, 'itemKind');
	const refs = all(data, 'itemRef');
	const amounts = all(data, 'itemAmount');
	const units = all(data, 'itemUnit');
	if (kinds.length === 0) errors.items = 'Add at least one item.';
	else if (kinds.length > MEAL_LIMITS.itemsMax)
		errors.items = `A meal can have at most ${MEAL_LIMITS.itemsMax} items.`;

	const items = kinds.slice(0, MEAL_LIMITS.itemsMax).flatMap((kind, i): MealItemInput[] => {
		const row: Partial<Record<MealItemField, string>> = {};
		const ref = refs[i] ?? '';
		const typed = amounts[i] ?? '';
		const unit = units[i] ?? '';
		const amount = Number(typed);
		if ((kind !== 'food' && kind !== 'recipe') || !UUID.test(ref)) row.item = ITEM_GONE;
		if (kind === 'recipe') {
			if (!/^\d+$/.test(typed) || amount < 1 || amount > PLAN_LIMITS.servingsMax)
				row.amount = `Enter a whole number from 1 to ${PLAN_LIMITS.servingsMax}.`;
		} else {
			// Stored with three decimals, so anything smaller would become 0.
			if (!/^\d+(\.\d+)?$/.test(typed) || amount < 0.001 || amount > PLAN_LIMITS.amountMax)
				row.amount = 'Enter an amount greater than 0.';
			if (!unit || unit.length > PLAN_LIMITS.unitMax) row.unit = 'Choose a unit.';
		}
		if (Object.keys(row).length > 0) {
			itemErrors[i] = row;
			return [];
		}
		return kind === 'recipe'
			? [{ kind, recipeId: ref, servings: amount }]
			: [{ kind: 'food', foodId: ref, amount, unit }];
	});

	if (Object.keys(errors).length > 0 || Object.keys(itemErrors).length > 0)
		return { ok: false, errors, itemErrors };
	return { ok: true, value: { name, items } };
};

const target = (data: FormData, errors: Record<string, string>): SlotTarget | null => {
	const date = text(data, 'date');
	const slot = text(data, 'slot');
	if (!isIsoDate(date)) errors.date = 'Pick a day.';
	if (!isSlot(slot)) errors.slot = 'Pick a meal.';
	return errors.date || errors.slot ? null : { date, slot: slot as Slot };
};

/** Adding a saved meal to a slot. */
export const parseAddMealForm = (data: FormData): FormResult<SlotTarget & { mealId: string }> => {
	const errors: Record<string, string> = {};
	const where = target(data, errors);
	const mealId = text(data, 'mealId');
	if (!UUID.test(mealId)) errors.mealId = 'Choose a meal.';
	if (!where || Object.keys(errors).length > 0) return { ok: false, errors };
	return { ok: true, value: { ...where, mealId } };
};

/** Saving a slot's entries as a meal: only the slot and a name, the server reads the entries. */
export const parseSaveSlotForm = (data: FormData): FormResult<SlotTarget & { name: string }> => {
	const errors: Record<string, string> = {};
	const where = target(data, errors);
	const name = text(data, 'name');
	const badName = nameError(name);
	if (badName) errors.name = badName;
	if (!where || Object.keys(errors).length > 0) return { ok: false, errors };
	return { ok: true, value: { ...where, name } };
};
