import { fail, redirect } from '@sveltejs/kit';
import { EMPTY_FOOD_FORM, parseFoodForm, readFoodForm } from '$lib/domain/food-form';
import { getLabelReader, type LabelFailure } from '$lib/server/ai/label-reader';
import { requireUserId } from '$lib/server/auth';
import { getFoodStore } from '$lib/server/foods';
import { DAILY_LABEL_READS, getImportUsage } from '$lib/server/import-usage';

export const load = async ({ locals }) => {
	const userId = requireUserId(locals);
	return {
		values: EMPTY_FOOD_FORM,
		labelsLeft: await getImportUsage().labelsLeftToday(userId),
		labelLimit: DAILY_LABEL_READS
	};
};

const FAILURES: Record<LabelFailure, { status: number; message: string }> = {
	'photo-missing': { status: 400, message: 'Choose a photo of the label.' },
	'photo-type': {
		status: 415,
		message: 'That file is not a photo we can read. Use a JPEG, PNG or WebP image.'
	},
	'photo-too-large': {
		status: 413,
		message: 'That photo is larger than 5 MB. Try a smaller one.'
	},
	'photo-unreadable': {
		status: 422,
		message: 'That photo could not be read. Try a smaller or clearer photo of the label.'
	},
	cooldown: { status: 429, message: 'Please wait a few seconds before reading another label.' },
	'daily-limit': {
		status: 429,
		message: `You have used all ${DAILY_LABEL_READS} label reads for today. The limit resets at midnight UTC. You can still type the values in.`
	},
	'no-label': {
		status: 422,
		message:
			'No Nutrition Facts label was found in that photo. Try another photo, or type the values in.'
	},
	'not-us': {
		status: 422,
		message: 'Only US Nutrition Facts labels can be read. Type the values in instead.'
	},
	unreadable: {
		status: 422,
		message:
			'The label in that photo could not be read. Try a sharper photo without glare, or type the values in.'
	},
	unavailable: {
		status: 503,
		message: 'Label reading is unavailable right now. Try again in a minute, or type the values in.'
	}
};

export const actions = {
	/** Reads a label photo into the form. Saves nothing; a failure returns what was typed. */
	read: async ({ locals, request }) => {
		const userId = requireUserId(locals);
		const data = await request.formData();
		const photo = data.get('photo');
		const typed = readFoodForm(data);
		// A name filled by the previous label belongs to that product, so the next read replaces it.
		const untouched = typed.name !== '' && typed.name === data.get('labelName');
		const name = untouched ? '' : typed.name;
		const result = await getLabelReader().read(userId, photo instanceof File ? photo : null, {
			...typed,
			name
		});
		if (result.ok) {
			return {
				values: result.values,
				notices: result.notices,
				labelName: name === '' ? result.values.name : ''
			};
		}
		const { status, message } = FAILURES[result.reason];
		return fail(status, {
			values: typed,
			labelFailure: message,
			labelsLeft: await getImportUsage().labelsLeftToday(userId)
		});
	},

	/** Saves the food. The values are untrusted, whether typed or filled from a label. */
	save: async ({ locals, request }) => {
		const userId = requireUserId(locals);
		const parsed = parseFoodForm(await request.formData());
		if (!parsed.ok) {
			return fail(400, {
				errors: parsed.errors,
				values: parsed.values,
				// A failure does not reload the page's data, and a failed read may have used one.
				labelsLeft: await getImportUsage().labelsLeftToday(userId)
			});
		}
		const id = await getFoodStore().create(userId, parsed.value);
		throw redirect(303, `/foods/${id}`);
	}
};
