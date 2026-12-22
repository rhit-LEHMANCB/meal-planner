import { formatAmount, type ParsedLine } from './ingredient-line';
import { rowStatus, type IngredientRowValues, type RecipeFormValues } from './recipe-form';

/** What an import hands to the review screen. Nothing here is saved until the user confirms. */
export interface ImportDraft {
	title: string;
	/** Null when the source did not say; the user must fill it in. Never guessed. */
	servings: number | null;
	totalMinutes: number | null;
	sourceUrl: string | null;
	ingredients: ParsedLine[];
	steps: string[];
}

/** The review form's starting values for a draft. */
export const draftToFormValues = (draft: ImportDraft): RecipeFormValues => ({
	title: draft.title,
	servings: draft.servings === null ? '' : String(draft.servings),
	totalMinutes: draft.totalMinutes === null ? '' : String(draft.totalMinutes),
	sourceUrl: draft.sourceUrl ?? '',
	ingredients: draft.ingredients.map((line) => ({
		raw: line.raw,
		amount: line.quantity === null ? '' : formatAmount(line.quantity),
		unit: line.unit ?? '',
		name: line.name,
		note: line.note ?? ''
	})),
	steps: draft.steps.join('\n')
});

/** Nutrition per serving as the source prints it. Only ever compared with the app's own numbers. */
export interface PrintedNutrition {
	calories: number;
	proteinG: number | null;
	carbsG: number | null;
	fatG: number | null;
}

/**
 * True when most ingredients came without an amount, as on the back of a recipe card. Lines that
 * need none ("salt to taste") do not count either way.
 */
export const amountsMissing = (rows: IngredientRowValues[]): boolean => {
	const expected = rows.filter((row) => rowStatus(row) !== 'skipped');
	return expected.filter((row) => row.amount.trim() === '').length > expected.length / 2;
};

/** Differences up to this share of the printed calories are normal between food databases. */
const PRINTED_TOLERANCE = 0.2;

/** How the app's calories compare with the printed ones: a whole percentage, or null when close. */
export const caloriesOff = (kcal: number, printed: PrintedNutrition): number | null => {
	const off = (kcal - printed.calories) / printed.calories;
	return Math.abs(off) > PRINTED_TOLERANCE ? Math.round(off * 100) : null;
};

/** True when a draft has nothing worth reviewing. */
export const isEmptyDraft = (draft: ImportDraft): boolean =>
	draft.title.trim() === '' && draft.ingredients.length === 0 && draft.steps.length === 0;
