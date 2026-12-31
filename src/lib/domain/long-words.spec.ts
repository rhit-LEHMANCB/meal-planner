import { describe, expect, it } from 'vitest';
import { wordParts } from './long-words';

const longOnes = (text: string) =>
	wordParts(text)
		.filter((p) => p.long)
		.map((p) => p.text.trim());

describe('wordParts', () => {
	it.each([
		'Strawberries',
		'Worcestershire sauce',
		'Sauce (Worcestershire), bottled',
		'Strawberry-rhubarb crisp',
		'CHEESE omelette',
		'Marshmallows',
		''
	])('keeps the words of "%s" whole', (text) => {
		expect(longOnes(text)).toEqual([]);
	});

	it('marks only the words that are too long', () => {
		expect(longOnes('Extra supercalifragilistic toast')).toEqual(['supercalifragilistic']);
		expect(longOnes('CHEESEBURGERS')).toEqual(['CHEESEBURGERS']);
		expect(longOnes('mushroomburger')).toEqual(['mushroomburger']);
		// No line break is allowed at a non-breaking space or between a hyphen and a digit.
		expect(longOnes('red\u00a0beans\u00a0and\u00a0rice')).toHaveLength(1);
		expect(longOnes('Mix 1-2-3-4-5-6-7-8-9-10')).toEqual(['1-2-3-4-5-6-7-8-9-10']);
	});

	it('joins back to the same text', () => {
		const text = ' Two  spaces - and-hyphens supercalifragilistic ';
		expect(
			wordParts(text)
				.map((p) => p.text)
				.join('')
		).toBe(text);
	});
});
