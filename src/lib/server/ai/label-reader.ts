import type { FoodFormValues } from '$lib/domain/food-form';
import { labelToForm, type LabelNotice, type LabelProblem } from '$lib/domain/label-import';
import { getImportUsage, type ImportUsage } from '../import-usage';
import { extractLabel } from './label-extract';
import { ModelError } from './model';
import { readPhoto, type PhotoProblem } from './photo';

export type LabelFailure =
	PhotoProblem | 'photo-unreadable' | 'cooldown' | 'daily-limit' | 'unavailable' | LabelProblem;

export type LabelReadResult =
	| { ok: true; values: FoodFormValues; notices: LabelNotice[] }
	| { ok: false; reason: LabelFailure };

export interface LabelReaderDeps {
	usage: Pick<ImportUsage, 'startImport' | 'reserveLabel' | 'refundLabel'>;
	extract: typeof extractLabel;
}

/**
 * Reads a label photo for one user into food form values. The photo is checked before the cooldown
 * starts, and a read is taken just before the model is asked. Nothing is saved.
 */
export const makeLabelReader = (deps: LabelReaderDeps) => ({
	async read(userId: string, file: File | null, typed: FoodFormValues): Promise<LabelReadResult> {
		const photo = await readPhoto(file);
		if (typeof photo === 'string') return { ok: false, reason: photo };
		if (!(await deps.usage.startImport(userId))) return { ok: false, reason: 'cooldown' };
		if (!(await deps.usage.reserveLabel(userId))) return { ok: false, reason: 'daily-limit' };
		try {
			return labelToForm(await deps.extract(photo), typed);
		} catch (error) {
			if (!(error instanceof ModelError)) {
				// A bug after the call; the model may have been reached, so the read is kept.
				console.error('Label reading failed:', (error as Error)?.message);
				return { ok: false, reason: 'unavailable' };
			}
			// Only a request that never reached the model is given back.
			if (!error.reachedModel) await deps.usage.refundLabel(userId);
			return { ok: false, reason: error.reason };
		}
	}
});

export type LabelReader = ReturnType<typeof makeLabelReader>;

export const getLabelReader = (): LabelReader =>
	makeLabelReader({ usage: getImportUsage(), extract: extractLabel });
