import Anthropic from '@anthropic-ai/sdk';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('$env/dynamic/private', () => ({ env: {} }));

import { extractLabel } from './label-extract';
import { salvageLabel } from './label-schema';

const log = vi.spyOn(console, 'error').mockImplementation(() => {});
beforeEach(() => log.mockClear());

const photo = { mediaType: 'image/jpeg' as const, data: new TextEncoder().encode('secret-photo') };
const answer = {
	label: 'us',
	productName: null,
	servingAmount: '2/3',
	servingUnit: 'cup',
	servingGrams: 55,
	servingMl: null,
	severalColumns: false,
	values: { kcal: 230, fatG: 8, carbsG: 37, proteinG: 3, sodiumMg: 160 },
	lessThan: [],
	unreadable: []
};
const call = (input: unknown) => ({
	stop_reason: 'tool_use',
	content: [{ type: 'tool_use', id: 't', name: 'save_label', input }]
});
const fake = (...results: unknown[]) => {
	const create = vi.fn(async () => {
		const next = results.shift();
		if (next instanceof Error) throw next;
		return next;
	});
	return { create, options: { client: { messages: { create } } as never, wait: async () => {} } };
};
const status = (code: number, message = 'fail') =>
	Anthropic.APIError.generate(code, { message }, message, new Headers());

describe('extractLabel', () => {
	it('sends the photo with a forced tool call and returns the label', async () => {
		const { create, options } = fake(call(answer));
		const label = await extractLabel(photo, options);
		expect(label).toMatchObject({ kind: 'us', servingGrams: 55, values: { kcal: 230 } });
		expect(label.values.potassiumMg).toBeNull();
		const [params] = create.mock.calls[0] as unknown as [Anthropic.MessageCreateParams];
		expect(params.tool_choice).toEqual({ type: 'tool', name: 'save_label' });
		expect(params.messages[0].content).toMatchObject([{ type: 'image' }, { type: 'text' }]);
	});

	it('reads a refusal or an answer without data as no label', async () => {
		const refusal = fake({ stop_reason: 'refusal', content: [] });
		expect((await extractLabel(photo, refusal.options)).kind).toBe('none');
		const text = fake({ stop_reason: 'end_turn', content: [{ type: 'text', text: 'hi' }] });
		expect((await extractLabel(photo, text.options)).kind).toBe('none');
	});

	it('retries one overload, then gives up without having reached the model', async () => {
		const once = fake(status(529), call(answer));
		expect((await extractLabel(photo, once.options)).kind).toBe('us');
		const twice = fake(status(529), status(529));
		await expect(extractLabel(photo, twice.options)).rejects.toMatchObject({
			reason: 'unavailable',
			reachedModel: false
		});
		const server = fake(status(500), status(529));
		await expect(extractLabel(photo, server.options)).rejects.toMatchObject({ reachedModel: true });
	});

	it('reports a photo the API refuses, and never logs photo data', async () => {
		const refused = fake(status(400, 'image exceeds the limit'));
		await expect(extractLabel(photo, refused.options)).rejects.toMatchObject({
			reason: 'photo-unreadable'
		});
		await extractLabel(photo, fake(status(500), status(500)).options).catch(() => {});
		expect(log).toHaveBeenCalled();
		const logged = JSON.stringify(log.mock.calls);
		expect(logged).not.toContain('secret-photo');
		expect(logged).not.toContain(Buffer.from('secret-photo').toString('base64'));
	});
});

describe('salvageLabel', () => {
	it('keeps good fields next to malformed ones', () => {
		expect(
			salvageLabel({
				...answer,
				productName: '  ',
				servingAmount: 1,
				servingGrams: 0,
				servingMl: 'x',
				values: { kcal: 230, fatG: -1, carbsG: '37', proteinG: 1.23456, made_up: 5 },
				lessThan: 'fiberG'
			})
		).toMatchObject({
			productName: null,
			servingAmount: '1',
			servingGrams: null,
			servingMl: null,
			values: { kcal: 230, fatG: null, carbsG: null, proteinG: 1.235 },
			lessThan: [],
			unreadable: ['fatG', 'carbsG']
		});
	});

	it('drops a number the model marked as unsure', () => {
		const label = salvageLabel({
			...answer,
			unreadable: ['sodiumMg', 'nonsense'],
			lessThan: ['fatG', 'sodiumMg']
		});
		expect(label.values).toMatchObject({ sodiumMg: null, fatG: null, kcal: 230 });
		expect([label.unreadable, label.lessThan]).toEqual([['sodiumMg'], ['fatG']]);
	});

	it.each([null, 'text', {}, { label: 'maybe' }])('reads %j as no label', (input) => {
		expect(salvageLabel(input).kind).toBe('none');
	});
});
