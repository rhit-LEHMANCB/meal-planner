import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('$env/dynamic/private', () => ({ env: {} }));
vi.spyOn(console, 'error').mockImplementation(() => {});

import { EMPTY_FOOD_FORM } from '$lib/domain/food-form';
import { makeLabelReader } from './label-reader';
import { salvageLabel } from './label-schema';
import { ModelError } from './model';
import { PHOTO_MAX_BYTES } from '$lib/domain/photo-size';

const steps: string[] = [];
const usage = { startImport: vi.fn(), reserveLabel: vi.fn(), refundLabel: vi.fn() };
const extract = vi.fn();
const reader = makeLabelReader({ usage, extract });
const label = salvageLabel({
	label: 'us',
	servingGrams: 55,
	values: { kcal: 230, fatG: 8, carbsG: 37, proteinG: 3 }
});
const jpeg = (size = 10) => {
	const bytes = new Uint8Array(size);
	bytes.set([0xff, 0xd8, 0xff]);
	return new File([bytes], 'label.jpg');
};
const read = (file: File | null) => reader.read('alice', file, EMPTY_FOOD_FORM);

beforeEach(() => {
	vi.resetAllMocks();
	steps.length = 0;
	usage.startImport.mockImplementation(async () => (steps.push('start'), true));
	usage.reserveLabel.mockImplementation(async () => (steps.push('reserve'), true));
	extract.mockImplementation(async () => (steps.push('model'), label));
});

describe('label reader', () => {
	it('starts, reserves, then asks the model', async () => {
		expect(await read(jpeg())).toMatchObject({ ok: true, values: { servingGrams: '55' } });
		expect(steps).toEqual(['start', 'reserve', 'model']);
		expect(usage.reserveLabel).toHaveBeenCalledWith('alice');
		expect(usage.refundLabel).not.toHaveBeenCalled();
	});

	it.each([
		['photo-missing', null],
		['photo-type', new File(['%PDF-1.7'], 'label.jpg')],
		['photo-too-large', jpeg(PHOTO_MAX_BYTES + 1)]
	])('refuses a %s file before anything is used', async (reason, file) => {
		expect(await read(file)).toEqual({ ok: false, reason });
		expect(steps).toEqual([]);
	});

	it('stops at the cooldown and at the daily limit without asking the model', async () => {
		usage.reserveLabel.mockResolvedValue(false);
		expect(await read(jpeg())).toEqual({ ok: false, reason: 'daily-limit' });
		usage.startImport.mockResolvedValue(false);
		expect(await read(jpeg())).toEqual({ ok: false, reason: 'cooldown' });
		expect(extract).not.toHaveBeenCalled();
	});

	it('gives a read back only when the model was never reached', async () => {
		extract.mockRejectedValueOnce(new ModelError('unavailable', false));
		expect(await read(jpeg())).toEqual({ ok: false, reason: 'unavailable' });
		expect(usage.refundLabel).toHaveBeenCalledTimes(1);
		extract.mockRejectedValueOnce(new ModelError('unavailable', true));
		await read(jpeg());
		extract.mockRejectedValueOnce(new TypeError('bug'));
		expect(await read(jpeg())).toEqual({ ok: false, reason: 'unavailable' });
		extract.mockResolvedValueOnce(salvageLabel({ label: 'none' }));
		expect(await read(jpeg())).toEqual({ ok: false, reason: 'no-label' });
		expect(usage.refundLabel).toHaveBeenCalledTimes(1);
	});
});
