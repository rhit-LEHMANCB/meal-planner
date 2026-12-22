// Parses the food form (My foods, the plan's "New food", the recipe and log "New food" dialogs).
// Values are entered per serving like a label, or per 100 g, and always stored per 100 g. Pure.
import { singular } from './food-match';
import { normalizeUnit, splitAmount } from './ingredient-line';
import { EXTRA_NUTRIENTS, type ExtraKey, type Extras } from './nutrients';

export const FOOD_LIMITS = {
	nameMax: 120,
	servingGramsMax: 5000,
	unitNameMax: 20,
	unitGramsMax: 100000,
	unitsMax: 30,
	kcalMax: 900,
	macroMax: 100
} as const;

/** Decimals the columns keep per 100 g (`numeric(7,2)` for the core four, `numeric(10,3)` extras). */
export const STORED_DECIMALS = { core: 2, extra: 3 } as const;

export type CoreKey = 'kcal' | 'proteinG' | 'carbsG' | 'fatG';
export type NutrientKey = CoreKey | ExtraKey;

export const CORE_NUTRIENTS: { key: CoreKey; label: string; unit: string; max100: number }[] = [
	{ key: 'kcal', label: 'Calories', unit: 'kcal', max100: FOOD_LIMITS.kcalMax },
	{ key: 'fatG', label: 'Total fat', unit: 'g', max100: FOOD_LIMITS.macroMax },
	{ key: 'carbsG', label: 'Total carbohydrate', unit: 'g', max100: FOOD_LIMITS.macroMax },
	{ key: 'proteinG', label: 'Protein', unit: 'g', max100: FOOD_LIMITS.macroMax }
];

/** Units that already convert by weight and so cannot be a food's own unit. */
export const WEIGHT_UNITS: ReadonlySet<string> = new Set(['g', 'kg', 'mg', 'oz', 'lb']);

export interface FoodUnitInput {
	unit: string;
	grams: number;
}

/** A validated food, per 100 g, ready to save. */
export interface FoodInput {
	name: string;
	servingGrams: number | null;
	servingName: string | null;
	kcalPer100g: number;
	proteinPer100g: number;
	carbsPer100g: number;
	fatPer100g: number;
	extras: Extras;
	/** The food's own units, the serving name's unit included (one of it, so "2/3 cup" gives a cup). */
	units: FoodUnitInput[];
}

/** What a store needs to create a food: the four core numbers, the rest optional. */
export type FoodRowInput = Pick<
	FoodInput,
	'name' | 'kcalPer100g' | 'proteinPer100g' | 'carbsPer100g' | 'fatPer100g'
> &
	Partial<Pick<FoodInput, 'extras' | 'servingGrams' | 'servingName' | 'units'>>;

/** The form as typed, to refill it after an error. */
export interface FoodFormValues {
	name: string;
	mode: 'serving' | 'per100';
	servingGrams: string;
	servingName: string;
	values: Partial<Record<NutrientKey, string>>;
	units: { name: string; grams: string }[];
}

export type FoodFormResult =
	| { ok: true; value: FoodInput; values: FoodFormValues }
	| { ok: false; errors: Record<string, string>; values: FoodFormValues };

interface FormLike {
	get(name: string): unknown;
	getAll(name: string): unknown[];
}

const text = (data: FormLike, key: string) => {
	const value = data.get(key);
	return typeof value === 'string' ? value.trim() : '';
};

const texts = (data: FormLike, key: string) =>
	data.getAll(key).map((v) => (typeof v === 'string' ? v.trim() : ''));

const NUMBER = /^\d+(\.\d+)?$/;

/** A unit name as it is stored, so it converts like an ingredient unit ("Tablespoon" → "tbsp"). */
export const canonicalUnit = (name: string) =>
	normalizeUnit(name) ?? name.trim().toLowerCase().replace(/\s+/g, ' ');

/** One of a unit no alias knows: "crackers" → "cracker". `singular` would make "cookies" a "cooky". */
const oneOf = (unit: string) =>
	/(cook|brown|smooth|vegg)ies$/.test(unit) ? unit.slice(0, -1) : singular(unit);

/** Splits a serving name's amount off, taking "1,5" as 1.5. */
const servingParts = (name: string) => splitAmount(name.replace(/^(\d+),(\d)/, '$1.$2'));

/**
 * A serving name's amount and unit: "1 bar" and "bar" → 1 bar, "2/3 cup" → 2/3 cup, "2 cookies" →
 * 2 cookie. A unit written with another amount than 1 is made singular, as it names one of them.
 */
const readServing = (name: string): { amount: number; unit: string } => {
	const { amount, rest } = servingParts(name);
	if (amount === null || amount === 1) return { amount: 1, unit: canonicalUnit(rest) };
	return { amount, unit: normalizeUnit(rest) ?? oneOf(canonicalUnit(rest)) };
};

/**
 * Foods saved before amounts counted may have the whole name as their serving's unit ("½ cup" =
 * 55 g). Such a unit is the serving itself: it always weighs the serving size, and no other unit is
 * derived while it is there. Plans and recipes may use it by name, so it is kept.
 */
export const isWholeNameUnit = (servingName: string, unit: string) =>
	readServing(servingName).amount !== 1 && canonicalUnit(unit) === canonicalUnit(servingName);

/** The serving as shown: "bar" → "1 bar"; "2/3 cup" already has its amount. */
export const servingLabel = (name: string) =>
	servingParts(name).amount === null ? `1 ${name}` : name;

const round = (n: number, places = 3) => Math.round(n * 10 ** places) / 10 ** places;

export const EMPTY_FOOD_FORM: FoodFormValues = {
	name: '',
	mode: 'serving',
	servingGrams: '',
	servingName: '',
	values: {},
	units: []
};

export const readFoodForm = (data: FormLike): FoodFormValues => {
	const names = texts(data, 'unitName');
	const grams = texts(data, 'unitGrams');
	return {
		name: text(data, 'name'),
		mode: text(data, 'mode') === 'per100' ? 'per100' : 'serving',
		servingGrams: text(data, 'servingGrams'),
		servingName: text(data, 'servingName'),
		values: Object.fromEntries(
			[...CORE_NUTRIENTS.map((n) => n.key), ...EXTRA_NUTRIENTS.map((n) => n.key)].map((k) => [
				k,
				text(data, k)
			])
		),
		units: Array.from({ length: Math.max(names.length, grams.length) }, (_, i) => ({
			name: names[i] ?? '',
			grams: grams[i] ?? ''
		})).filter((u) => u.name !== '' || u.grams !== '')
	};
};

/** Validates the food form. Errors are keyed by input name; unit rows by `unit-<index>`. */
export const parseFoodForm = (data: FormLike): FoodFormResult => {
	const values = readFoodForm(data);
	const errors: Record<string, string> = {};

	if (values.name === '') errors.name = 'Name is required.';
	else if (values.name.length > FOOD_LIMITS.nameMax)
		errors.name = `Name must be ${FOOD_LIMITS.nameMax} characters or fewer.`;

	let servingGrams: number | null = null;
	if (values.servingGrams !== '') {
		// Rounded as it is stored, so the unit's weight is the same when the food is reopened.
		const n = round(Number(values.servingGrams), 2);
		if (!NUMBER.test(values.servingGrams) || n <= 0 || n > FOOD_LIMITS.servingGramsMax) {
			errors.servingGrams = `Enter the serving size in grams, more than 0 and at most ${FOOD_LIMITS.servingGramsMax.toLocaleString('en-US')}.`;
		} else servingGrams = n;
	} else if (values.mode === 'serving') {
		errors.servingGrams = 'Enter the serving size in grams.';
	}
	const servingName = values.servingName === '' ? null : values.servingName;
	const serving = servingName ? readServing(servingName) : null;
	if (servingName && servingName.length > FOOD_LIMITS.unitNameMax) {
		errors.servingName = `Serving name: ${FOOD_LIMITS.unitNameMax} characters or fewer.`;
	} else if (serving && WEIGHT_UNITS.has(serving.unit)) {
		errors.servingName = 'Use a name such as "bar" or "cup", not a weight unit.';
	}

	// The entered numbers, on their own basis (per serving or per 100 g).
	const entered: Partial<Record<NutrientKey, number | null>> = {};
	const readNumber = (key: NutrientKey, required: boolean) => {
		const raw = values.values[key] ?? '';
		if (raw === '') {
			if (required) errors[key] = 'Required.';
			entered[key] = null;
			return;
		}
		if (!NUMBER.test(raw)) {
			errors[key] = 'Enter a number, 0 or more.';
			return;
		}
		entered[key] = Number(raw);
	};
	for (const n of CORE_NUTRIENTS) readNumber(n.key, true);
	for (const n of EXTRA_NUTRIENTS) readNumber(n.key, false);

	// Parts cannot exceed their totals (checked on the entered basis).
	for (const n of EXTRA_NUTRIENTS) {
		const value = entered[n.key];
		if (value == null || !n.parent || errors[n.key]) continue;
		const parent = entered[n.parent as NutrientKey];
		if (parent != null && value > parent) {
			const parentLabel =
				CORE_NUTRIENTS.find((c) => c.key === n.parent)?.label ??
				EXTRA_NUTRIENTS.find((e) => e.key === n.parent)?.label ??
				'its total';
			errors[n.key] = `${n.label} cannot be more than ${parentLabel.toLowerCase()}.`;
		}
	}

	const factor = values.mode === 'serving' ? (servingGrams ? 100 / servingGrams : null) : 1;
	// Rounded once, to the column's decimals, so what is stored is what was computed.
	const per100 = (key: NutrientKey) => {
		const v = entered[key];
		if (v == null || factor === null) return null;
		const core = CORE_NUTRIENTS.some((n) => n.key === key);
		return round(v * factor, core ? STORED_DECIMALS.core : STORED_DECIMALS.extra);
	};

	// Ranges per 100 g, once converted.
	if (factor !== null) {
		for (const n of [...CORE_NUTRIENTS, ...EXTRA_NUTRIENTS]) {
			const v = per100(n.key);
			if (v !== null && v > n.max100 && !errors[n.key]) {
				errors[n.key] =
					`That is ${v.toLocaleString('en-US')} ${n.unit} per 100 g; the most allowed is ${n.max100.toLocaleString('en-US')}.`;
			}
		}
	}

	const units: FoodUnitInput[] = [];
	const seen = new Set<string>();
	values.units.forEach((u, i) => {
		const key = `unit-${i}`;
		const unit = canonicalUnit(u.name);
		const grams = Number(u.grams);
		if (u.name === '' || u.name.length > FOOD_LIMITS.unitNameMax) {
			errors[key] = `Give the unit a name of 1 to ${FOOD_LIMITS.unitNameMax} characters.`;
		} else if (WEIGHT_UNITS.has(unit)) {
			errors[key] = `"${u.name}" is already a weight unit.`;
		} else if (seen.has(unit)) {
			errors[key] = `There is already a unit "${unit}".`;
		} else if (!NUMBER.test(u.grams) || grams <= 0 || grams > FOOD_LIMITS.unitGramsMax) {
			errors[key] = 'Enter the unit’s weight in grams, more than 0.';
		} else {
			seen.add(unit);
			units.push({ unit, grams: round(grams, 2) });
		}
	});
	if (values.units.length > FOOD_LIMITS.unitsMax) {
		errors.units = `A food can have at most ${FOOD_LIMITS.unitsMax} units.`;
	}
	const wholeName = servingName ? units.find((u) => isWholeNameUnit(servingName, u.unit)) : null;
	if (wholeName && servingGrams !== null) wholeName.grams = servingGrams;
	if (serving && servingGrams !== null && !wholeName && !errors.servingName) {
		// One of the unit: 55 g for "2/3 cup" makes a cup 82.5 g.
		const grams = round(servingGrams / serving.amount, 2);
		if (seen.has(serving.unit)) {
			errors.servingName = `There is already a unit "${serving.unit}" below.`;
		} else if (!(grams > 0 && grams <= FOOD_LIMITS.unitGramsMax)) {
			errors.servingName = 'Check the amount in the serving name.';
		} else units.unshift({ unit: serving.unit, grams });
	}

	if (Object.keys(errors).length > 0) return { ok: false, errors, values };
	const extras: Extras = {};
	for (const n of EXTRA_NUTRIENTS) extras[n.key] = per100(n.key);
	return {
		ok: true,
		values,
		value: {
			name: values.name,
			servingGrams,
			// A serving name only means something with a serving size. An amount other than 1 is kept.
			servingName:
				serving && servingGrams !== null
					? serving.amount === 1
						? serving.unit
						: servingName
					: null,
			kcalPer100g: per100('kcal')!,
			proteinPer100g: per100('proteinG')!,
			carbsPer100g: per100('carbsG')!,
			fatPer100g: per100('fatG')!,
			extras,
			units
		}
	};
};

/** A stored food as form values: per serving when it has a serving, else per 100 g. */
export const foodToFormValues = (food: {
	name: string;
	servingGrams: number | null;
	servingName: string | null;
	kcalPer100g: number;
	proteinPer100g: number;
	carbsPer100g: number;
	fatPer100g: number;
	extras: Extras;
	units: FoodUnitInput[];
}): FoodFormValues => {
	const toServing = food.servingGrams ? food.servingGrams / 100 : 1;
	const back = food.servingGrams ? 100 / food.servingGrams : 1;
	const serving = food.servingName ? readServing(food.servingName) : null;
	// The derived unit is the serving row, not a separate one.
	const servingUnitGrams =
		serving &&
		food.servingGrams &&
		!food.units.some((u) => isWholeNameUnit(food.servingName!, u.unit))
			? round(food.servingGrams / serving.amount, 2)
			: null;
	// The shortest number that, saved again through `parseFoodForm` and the column's rounding, gives
	// back exactly the stored value. So an unchanged form never changes what is stored, and a label
	// entered as 230 kcal per 60 g reopens as 230, not 229.998.
	const show = (v: number | null | undefined, storedDecimals: number) => {
		if (v == null) return '';
		const stored = round(v, storedDecimals);
		for (let d = 0; d <= 8; d++) {
			const candidate = round(v * toServing, d);
			if (round(candidate * back, storedDecimals) === stored) return String(candidate);
		}
		return String(round(v * toServing, 8));
	};
	return {
		name: food.name,
		mode: food.servingGrams ? 'serving' : 'per100',
		servingGrams: food.servingGrams ? String(food.servingGrams) : '',
		servingName: food.servingName ?? '',
		values: {
			kcal: show(food.kcalPer100g, STORED_DECIMALS.core),
			proteinG: show(food.proteinPer100g, STORED_DECIMALS.core),
			carbsG: show(food.carbsPer100g, STORED_DECIMALS.core),
			fatG: show(food.fatPer100g, STORED_DECIMALS.core),
			...Object.fromEntries(
				EXTRA_NUTRIENTS.map((n) => [n.key, show(food.extras[n.key], STORED_DECIMALS.extra)])
			)
		},
		// The serving's own unit is the serving row, not a separate unit.
		units: food.units
			.filter((u) => !(u.unit === serving?.unit && u.grams === servingUnitGrams))
			.map((u) => ({ name: u.unit, grams: String(u.grams) }))
	};
};
