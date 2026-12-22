import { fail, redirect } from '@sveltejs/kit';
import { applyMatches } from '$lib/domain/food-match';
import type { FoodNutrition } from '$lib/domain/nutrition';
import { parseRecipeForm, rowStatus, type RecipeFormValues } from '$lib/domain/recipe-form';
import { RECIPE_PHOTOS_MAX } from '$lib/domain/photo-size';
import {
	amountsMissing,
	draftToFormValues,
	type PrintedNutrition
} from '$lib/domain/recipe-import';
import { getImporter, type ImportFailure, type ImportResult } from '$lib/server/ai/import';
import type { MatchStatus } from '$lib/server/ai/food-match';
import { readPrinted } from '$lib/server/ai/recipe-schema';
import { requireUserId } from '$lib/server/auth';
import { getFoodStore } from '$lib/server/foods';
import { DAILY_AI_IMPORTS, getImportUsage } from '$lib/server/import-usage';
import { getRecipeStore } from '$lib/server/recipes';

export type ImportSource = 'link' | 'text' | 'photo';
const SOURCES: ImportSource[] = ['link', 'text', 'photo'];

/** How the review screen describes where the draft came from. */
export interface ReviewInfo {
	via: 'structured' | 'ai' | null;
	ingredientCount: number;
	needsCheck: number;
	droppedIngredients: number;
	droppedSteps: number;
	truncated: boolean;
	/** Most ingredients came without an amount. */
	amountsMissing: boolean;
	/** Nutrition per serving the source prints, for comparison only. */
	printed: PrintedNutrition | null;
	/** How AI food matching went; null when the review was refilled after a failed save. */
	matching: MatchStatus | null;
}

const sourceOf = (url: URL): ImportSource | null =>
	SOURCES.find((s) => s === url.searchParams.get('source')) ?? null;

export const load = async ({ locals, url }) => {
	const userId = requireUserId(locals);
	const asked = sourceOf(url);
	return {
		source: asked ?? ('link' as ImportSource),
		aiLeft: await getImportUsage().remainingToday(userId),
		dailyLimit: DAILY_AI_IMPORTS
	};
};

const MESSAGES: Record<ImportFailure, string> = {
	'link-invalid':
		'That link cannot be imported. Use a web address that starts with http:// or https://.',
	'link-refused': 'That link cannot be imported. Only public web pages can be read.',
	'link-unreadable':
		'We could not read a recipe from that page. Some sites do not allow it. Paste the recipe text instead.',
	cooldown: 'Please wait a few seconds before starting another import.',
	'daily-limit': `You have used all ${DAILY_AI_IMPORTS} AI imports for today. The limit resets at midnight UTC. Links to pages with recipe data still work, and you can always add a recipe by hand.`,
	'text-empty': 'Paste the recipe text to import.',
	'text-too-long': 'That text is too long. Paste at most 20,000 characters.',
	'photo-missing': 'Choose a photo of the recipe.',
	'photo-type': 'That file is not a photo we can read. Use a JPEG, PNG or WebP image.',
	'photo-too-large': 'That photo is larger than 5 MB. Try a smaller one.',
	'photos-too-many': `Choose at most ${RECIPE_PHOTOS_MAX} photos of one recipe.`,
	'photos-too-large': 'Those photos are larger than 5 MB together. Try fewer or smaller ones.',
	'photo-unreadable': 'That photo could not be read. Try a smaller or clearer photo of the recipe.',
	'no-recipe': 'No recipe was found in that. Check it and try again, or add the recipe by hand.',
	unavailable: 'Recipe import is unavailable right now. Try again in a minute.'
};

const STATUS: Record<ImportFailure, number> = {
	'link-invalid': 400,
	'link-refused': 400,
	'link-unreadable': 422,
	cooldown: 429,
	'daily-limit': 429,
	'text-empty': 400,
	'text-too-long': 400,
	'photo-missing': 400,
	'photo-type': 415,
	'photo-too-large': 413,
	'photos-too-many': 400,
	'photos-too-large': 413,
	'photo-unreadable': 422,
	'no-recipe': 422,
	unavailable: 503
};

const field = (data: FormData, name: string) => {
	const value = data.get(name);
	return typeof value === 'string' ? value : '';
};

/** Numbers for the foods the rows link, for the review's nutrition preview (visible foods only). */
const nutritionOf = async (
	userId: string,
	values: RecipeFormValues
): Promise<Record<string, FoodNutrition>> =>
	Object.fromEntries(
		await getFoodStore().nutritionFor(
			userId,
			values.ingredients.flatMap((row) => (row.foodId ? [row.foodId] : []))
		)
	);

/** Turns an import result into the page's form state: the review, or the error and what was typed. */
const respond = async (
	userId: string,
	source: ImportSource,
	result: ImportResult,
	typed: { link?: string; text?: string; sourceUrl?: string }
) => {
	if (!result.ok) {
		return fail(STATUS[result.reason], {
			source,
			reason: result.reason,
			message: MESSAGES[result.reason],
			link: typed.link ?? '',
			text: typed.text ?? '',
			sourceUrl: typed.sourceUrl ?? ''
		});
	}
	const draftValues = draftToFormValues(result.draft);
	// AI matches become linked rows (marked) and weight estimates; the rows start unlinked.
	const values: RecipeFormValues = {
		...draftValues,
		ingredients: applyMatches(draftValues.ingredients, result.matches, () => undefined)
	};
	const foodNutrition = await nutritionOf(userId, values);
	const info: ReviewInfo = {
		via: result.via,
		ingredientCount: values.ingredients.length,
		needsCheck: values.ingredients.filter((row) => rowStatus(row) === 'check').length,
		droppedIngredients: result.droppedIngredients,
		droppedSteps: result.droppedSteps,
		truncated: result.truncated,
		amountsMissing: amountsMissing(values.ingredients),
		printed: result.printed,
		matching: result.matching
	};
	return { source, review: { values, info, foodNutrition } };
};

export const actions = {
	link: async ({ request, locals }) => {
		const userId = requireUserId(locals);
		const link = field(await request.formData(), 'link').trim();
		return respond(userId, 'link', await getImporter().fromLink(userId, link), { link });
	},

	text: async ({ request, locals }) => {
		const userId = requireUserId(locals);
		const data = await request.formData();
		const text = field(data, 'text');
		const sourceUrl = field(data, 'sourceUrl');
		return respond(userId, 'text', await getImporter().fromText(userId, text, sourceUrl || null), {
			text,
			sourceUrl
		});
	},

	photo: async ({ request, locals }) => {
		const userId = requireUserId(locals);
		const photos = (await request.formData()).getAll('photo');
		return respond(
			userId,
			'photo',
			await getImporter().fromPhotos(
				userId,
				photos.filter((p) => p instanceof File)
			),
			{}
		);
	},

	/** Saves the reviewed recipe. The review's values are untrusted and validated like any recipe. */
	save: async ({ request, locals, url }) => {
		const userId = requireUserId(locals);
		const data = await request.formData();
		const result = parseRecipeForm(data);
		const store = getRecipeStore();
		const errors = result.ok
			? { rows: await store.foodErrors(userId, result.value) }
			: result.errors;
		if (!result.ok || Object.keys(errors.rows ?? {}).length > 0) {
			const values: RecipeFormValues = result.values;
			return fail(400, {
				source: sourceOf(url),
				review: {
					values,
					// The draft's origin is not posted back, so its "structured data" or "AI parsed"
					// notice is not repeated; the field errors are what matter now.
					info: {
						via: null,
						ingredientCount: values.ingredients.length,
						needsCheck: values.ingredients.filter((row) => rowStatus(row) === 'check').length,
						droppedIngredients: 0,
						droppedSteps: 0,
						truncated: false,
						amountsMissing: amountsMissing(values.ingredients),
						printed: readPrinted(data.get('printedNutrition')),
						matching: null
					} satisfies ReviewInfo,
					foodNutrition: await nutritionOf(userId, values)
				},
				errors: result.ok ? { ...errors, ingredients: 'Fix the highlighted ingredients.' } : errors
			});
		}
		const id = await store.create(userId, result.value);
		throw redirect(303, `/recipes/${id}`);
	}
};
