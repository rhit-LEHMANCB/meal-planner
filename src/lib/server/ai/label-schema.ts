import { z } from 'zod';
import type { NutrientKey } from '$lib/domain/food-form';
import { LABEL_NUTRIENTS, type LabelRead } from '$lib/domain/label-import';

const KEYS = LABEL_NUTRIENTS.map((n) => n.key);
const keyList = z.array(z.enum(KEYS as [NutrientKey, ...NutrientKey[]]));

/** What the model is asked to return for one label photo (the tool's input schema). */
export const labelSchema = z.object({
	label: z
		.enum(['us', 'other', 'none'])
		.describe(
			'"us" for a US FDA "Nutrition Facts" label; "other" for another country\'s nutrition table (per 100 g columns, kJ, salt, bilingual); "none" when the photo shows no nutrition label.'
		),
	productName: z
		.string()
		.nullable()
		.describe('Brand and product name, only when printed in the photo. Otherwise null.'),
	servingAmount: z
		.string()
		.nullable()
		.describe(
			'Only the number of the household serving, without its unit: "2/3" in "2/3 cup (55g)", "1" in "1 bottle (355 mL)".'
		),
	servingUnit: z
		.string()
		.nullable()
		.describe(
			'Only the household unit, without the number: "cup" in "2/3 cup (55g)", "bottle" in "1 bottle (355 mL)".'
		),
	servingGrams: z.number().nullable().describe('Grams of one serving as printed, else null.'),
	servingMl: z.number().nullable().describe('Milliliters of one serving as printed, else null.'),
	severalColumns: z.boolean().describe('True when there is more than one column of amounts.'),
	values: z
		.object(
			Object.fromEntries(
				LABEL_NUTRIENTS.map((n) => [n.key, z.number().nullable().describe(`${n.label}, ${n.unit}`)])
			)
		)
		.describe('Amounts for one serving as packaged. Null when not printed as an amount.'),
	lessThan: keyList.describe('Values printed as "less than" or "<" an amount.'),
	unreadable: keyList.describe('Values that are printed but cannot be read with certainty.')
});

const text = z.string().trim().min(1).nullable().catch(null);
/** Three decimals is more than any label prints, and keeps the form's plain number format. */
const number = z
	.number()
	.finite()
	.nonnegative()
	.transform((n) => Math.round(n * 1000) / 1000)
	.nullable()
	.catch(null);

const positive = (value: unknown) => number.parse(value ?? null) || null;

const keys = (value: unknown): NutrientKey[] =>
	Array.isArray(value) ? KEYS.filter((k) => value.includes(k)) : [];

/** Keeps every usable field of the model's answer; anything malformed counts as not read. */
export const salvageLabel = (input: unknown): LabelRead => {
	const obj = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
	const printed = (obj.values && typeof obj.values === 'object' ? obj.values : {}) as Record<
		string,
		unknown
	>;
	// An amount in an unusable form was printed, so it counts as unreadable rather than absent.
	const unusable = KEYS.filter((k) => printed[k] != null && number.parse(printed[k]) === null);
	const unreadable = [...new Set([...keys(obj.unreadable), ...unusable])];
	const lessThan = keys(obj.lessThan).filter((k) => !unreadable.includes(k));
	const unsure = new Set([...unreadable, ...lessThan]);
	return {
		kind: obj.label === 'us' || obj.label === 'other' ? obj.label : 'none',
		productName: text.parse(obj.productName ?? null),
		servingAmount: text.parse(
			typeof obj.servingAmount === 'number'
				? String(obj.servingAmount)
				: (obj.servingAmount ?? null)
		),
		servingUnit: text.parse(obj.servingUnit ?? null),
		servingGrams: positive(obj.servingGrams),
		servingMl: positive(obj.servingMl),
		severalColumns: obj.severalColumns === true,
		// A number the model itself marked as uncertain is never used.
		values: Object.fromEntries(
			KEYS.map((k) => [k, unsure.has(k) ? null : number.parse(printed[k] ?? null)])
		),
		lessThan,
		unreadable
	};
};
