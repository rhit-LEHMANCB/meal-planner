import { z } from 'zod';
import {
	formatIngredientLine,
	parseIngredientLine,
	type ParsedLine
} from '$lib/domain/ingredient-line';
import type { ImportDraft, PrintedNutrition } from '$lib/domain/recipe-import';

/**
 * What the model is asked to return for one imported recipe (the tool's input schema).
 * The app's nutrition numbers come from the foods table. `printedNutrition` only copies what the
 * source prints, for comparison on the review; it is never saved.
 */
export const parsedRecipeSchema = z.object({
	title: z.string().describe('The recipe title as written, or "" when the source has none.'),
	servings: z.number().int().positive().nullable().describe('Null when the source does not say.'),
	totalMinutes: z.number().int().positive().nullable(),
	ingredients: z.array(
		z.object({
			rawText: z.string().describe('The ingredient line exactly as written.'),
			quantity: z
				.number()
				.positive()
				.nullable()
				.describe('Null when no amount is given ("salt to taste").'),
			unit: z.string().nullable().describe('g, oz, lb, cup, tbsp, tsp, ml, each, can ... or null.'),
			name: z.string().describe('Plain ingredient name without prep notes, e.g. "yellow onion".'),
			note: z.string().nullable().describe('Prep note such as "diced" or "drained".')
		})
	),
	instructions: z.array(z.string()),
	printedNutrition: z
		.object({
			calories: z.number().positive().nullable(),
			proteinG: z.number().nonnegative().nullable(),
			carbsG: z.number().nonnegative().nullable(),
			fatG: z.number().nonnegative().nullable()
		})
		.nullable()
		.describe('Nutrition per serving exactly as printed in the source, or null when none is.')
});

export type ParsedRecipe = z.infer<typeof parsedRecipeSchema>;

const optionalText = z.string().trim().min(1).nullable().catch(null);

/** One ingredient as the model may actually return it: every field checked on its own. */
const lenientIngredient = z.object({
	rawText: z.string().trim().catch(''),
	quantity: z.number().positive().finite().nullable().catch(null),
	unit: optionalText,
	name: z.string().trim().catch(''),
	note: optionalText
});

const printedGrams = z.number().nonnegative().max(1000).nullable().catch(null);

/** Printed nutrition the review posts back as JSON, so a failed save keeps the comparison. */
export const readPrinted = (json: unknown): PrintedNutrition | null => {
	try {
		return typeof json === 'string' ? lenientPrinted.parse(JSON.parse(json)) : null;
	} catch {
		return null;
	}
};

/** Printed nutrition needs believable calories; the rest is optional. */
const lenientPrinted = z
	.object({
		calories: z.number().positive().max(10_000),
		proteinG: printedGrams,
		carbsG: printedGrams,
		fatG: printedGrams
	})
	.nullable()
	.catch(null);

const positiveInt = z.number().int().positive().nullable().catch(null);

export interface SalvagedRecipe {
	draft: ImportDraft;
	/** Ingredient and step rows that were unusable and left out. */
	droppedIngredients: number;
	droppedSteps: number;
	/** Nutrition per serving printed in the source; shown for comparison, never saved. */
	printed: PrintedNutrition | null;
	/** The model ran out of room, so the end of the recipe may be missing. */
	truncated: boolean;
}

/**
 * Keeps every usable part of the model's output instead of rejecting it whole: a missing
 * title or servings stays blank for the user, unusable rows are dropped and counted.
 */
export const salvageRecipe = (input: unknown, sourceUrl: string | null): SalvagedRecipe => {
	const obj = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;

	const ingredients: ParsedLine[] = [];
	let droppedIngredients = 0;
	for (const item of Array.isArray(obj.ingredients) ? obj.ingredients : []) {
		const parsed = lenientIngredient.safeParse(item);
		const row = parsed.success && item && typeof item === 'object' ? parsed.data : null;
		if (!row || (row.rawText === '' && row.name === '')) {
			droppedIngredients++;
			continue;
		}
		if (row.name === '') {
			ingredients.push(parseIngredientLine(row.rawText));
			continue;
		}
		const fields = { quantity: row.quantity, unit: row.unit, name: row.name, note: row.note };
		ingredients.push({ raw: row.rawText || formatIngredientLine(fields), ...fields });
	}

	const steps: string[] = [];
	let droppedSteps = 0;
	for (const step of Array.isArray(obj.instructions) ? obj.instructions : []) {
		if (typeof step === 'string' && step.trim() !== '') steps.push(step.trim());
		else droppedSteps++;
	}

	return {
		draft: {
			title: typeof obj.title === 'string' ? obj.title.trim() : '',
			servings: positiveInt.parse(obj.servings),
			totalMinutes: positiveInt.parse(obj.totalMinutes),
			sourceUrl,
			ingredients,
			steps
		},
		droppedIngredients,
		droppedSteps,
		printed: lenientPrinted.parse(obj.printedNutrition),
		truncated: false
	};
};
