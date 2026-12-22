// Turns what the model copied from a Nutrition Facts label into food form values and notices.
// The model only transcribes; every rule (mL as grams, what stays blank, what to check) is here. Pure.
import {
	canonicalUnit,
	CORE_NUTRIENTS,
	FOOD_LIMITS,
	WEIGHT_UNITS,
	type FoodFormValues,
	type NutrientKey
} from './food-form';
import { splitAmount } from './ingredient-line';
import { EXTRA_NUTRIENTS } from './nutrients';

/** Every nutrient a label can fill, in label order. */
export const LABEL_NUTRIENTS: { key: NutrientKey; label: string; unit: string }[] = [
	...CORE_NUTRIENTS,
	...EXTRA_NUTRIENTS
];

/** A label as read: printed numbers only, null for anything not printed or not legible. */
export interface LabelRead {
	/** `us`: a US Nutrition Facts label. `other`: another country's format. `none`: no label. */
	kind: 'us' | 'other' | 'none';
	/** The product's name, only when visible in the photo. */
	productName: string | null;
	/** The household serving as printed: "2/3" and "cup". */
	servingAmount: string | null;
	servingUnit: string | null;
	servingGrams: number | null;
	servingMl: number | null;
	/** More than one column of values (per container, as prepared). */
	severalColumns: boolean;
	values: Partial<Record<NutrientKey, number | null>>;
	/** Printed only as "less than" an amount. */
	lessThan: NutrientKey[];
	/** Printed but not legible. */
	unreadable: NutrientKey[];
}

export type LabelProblem = 'no-label' | 'not-us' | 'unreadable';

export interface LabelNotice {
	kind: 'volume' | 'serving' | 'columns' | 'unreadable' | 'less-than' | 'mismatch';
	text: string;
}

export type LabelFormResult =
	| { ok: true; values: FoodFormValues; notices: LabelNotice[] }
	| { ok: false; reason: LabelProblem };

/** Millilitres and litres: a volume serving is already the serving size, so it is no unit. */
const VOLUME_ONLY = new Set(['ml', 'l']);

/** Printed text without "about", notes in parentheses and extra spaces. */
const plain = (text: string | null) =>
	(text ?? '')
		.replace(/\([^)]*\)?/g, '')
		.replace(/^\s*about\s+/i, '')
		.replace(/\s+/g, ' ')
		.trim();

/**
 * "2/3" and "cup" → "2/3 cup"; blank when it would not make a usable unit. The model sometimes
 * repeats one part in the other ("1 bottle" and "bottle", or "1" and "1 bottle").
 */
const servingName = (printedAmount: string | null, printedUnit: string | null): string => {
	const amount = plain(printedAmount);
	const unit = plain(printedUnit);
	if (!amount || !unit) return '';
	const inAmount = splitAmount(amount);
	const inUnit = splitAmount(unit);
	const count = inAmount.amount === null ? amount : amount.slice(0, -inAmount.rest.length).trim();
	const repeated = inUnit.amount !== null && inUnit.amount === splitAmount(`${count} x`).amount;
	const name = `${count} ${repeated ? inUnit.rest : unit}`;
	const parts = splitAmount(name);
	if (!parts.amount || name.length > FOOD_LIMITS.unitNameMax) return '';
	// "1 100 calorie pack" would be read back as 100 of a "calorie pack".
	if (splitAmount(parts.rest).amount !== null) return '';
	const canonical = canonicalUnit(parts.rest);
	return WEIGHT_UNITS.has(canonical) || VOLUME_ONLY.has(canonical) ? '' : name;
};

const names = (keys: NutrientKey[]) =>
	LABEL_NUTRIENTS.filter((n) => keys.includes(n.key))
		.map((n) => n.label.toLowerCase().replace('vitamin d', 'vitamin D'))
		.join(', ');

/** Calories far from 4 kcal per g of carbs and protein plus 9 per g of fat, past label rounding. */
const looksWrong = (v: LabelRead['values']): boolean => {
	const { kcal, fatG, carbsG, proteinG } = v;
	if (kcal == null || fatG == null || carbsG == null || proteinG == null) return false;
	return Math.abs(kcal - (4 * carbsG + 4 * proteinG + 9 * fatG)) > Math.max(30, kcal * 0.25);
};

/**
 * The food form filled from a label. A typed name and typed units are kept; every serving and
 * nutrient field is replaced, so the numbers of two labels never mix.
 */
export const labelToForm = (label: LabelRead, typed: FoodFormValues): LabelFormResult => {
	if (label.kind === 'none') return { ok: false, reason: 'no-label' };
	if (label.kind === 'other') return { ok: false, reason: 'not-us' };
	if (CORE_NUTRIENTS.every((n) => label.values[n.key] == null)) {
		return { ok: false, reason: 'unreadable' };
	}

	const notices: LabelNotice[] = [];
	const size = label.servingGrams ?? label.servingMl;
	if (size === null) {
		notices.push({
			kind: 'serving',
			text: 'The serving size could not be read. Enter its weight in grams.'
		});
	} else if (label.servingGrams === null) {
		notices.push({
			kind: 'volume',
			text: `The label gives the serving only as ${size} mL, so its weight is estimated at 1 g per mL. Correct it if you know the weight.`
		});
	}
	if (label.severalColumns) {
		notices.push({
			kind: 'columns',
			text: 'The label has more than one column. The values for one serving as packaged were used.'
		});
	}
	// The four core values are required, so a missing one is pointed out even if it is not printed.
	const unreadable = [
		...label.unreadable,
		...CORE_NUTRIENTS.map((n) => n.key).filter(
			(k) => label.values[k] == null && !label.lessThan.includes(k) && !label.unreadable.includes(k)
		)
	];
	if (unreadable.length > 0) {
		notices.push({
			kind: 'unreadable',
			text: `Could not be read and left blank: ${names(unreadable)}.`
		});
	}
	if (label.lessThan.length > 0) {
		notices.push({
			kind: 'less-than',
			text: `Printed only as “less than” an amount and left blank: ${names(label.lessThan)}.`
		});
	}
	if (looksWrong(label.values)) {
		notices.push({
			kind: 'mismatch',
			text: 'The calories do not match the fat, carbohydrate and protein. Check those four numbers against the label.'
		});
	}

	return {
		ok: true,
		notices,
		values: {
			name: typed.name || (label.productName ?? '').slice(0, FOOD_LIMITS.nameMax).trim(),
			mode: 'serving',
			servingGrams: size === null ? '' : String(size),
			servingName: servingName(label.servingAmount, label.servingUnit),
			values: Object.fromEntries(
				LABEL_NUTRIENTS.map((n) => {
					const value = label.values[n.key];
					return [n.key, value == null ? '' : String(value)];
				})
			),
			units: typed.units
		}
	};
};
