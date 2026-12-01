import { describe, expect, it } from 'vitest';
import {
	formatGrams,
	formatKcal,
	formatNutrient,
	formatMinutes,
	formatServings,
	hostname
} from './format';

describe('format', () => {
	it('formats minutes', () => {
		expect(formatMinutes(55)).toBe('55 min');
		expect(formatMinutes(60)).toBe('1 h');
		expect(formatMinutes(90)).toBe('1 h 30 min');
		expect(formatMinutes(125)).toBe('2 h 5 min');
	});

	it('pluralizes servings', () => {
		expect(formatServings(1)).toBe('1 serving');
		expect(formatServings(6)).toBe('6 servings');
	});

	it('extracts a display host from web links only', () => {
		expect(hostname('https://www.example.com/a/b')).toBe('example.com');
		expect(hostname('http://recipes.example.org')).toBe('recipes.example.org');
		expect(hostname(null)).toBeNull();
		expect(hostname('javascript:alert(1)')).toBeNull();
		expect(hostname('nonsense')).toBeNull();
	});

	it('formats kcal and grams as whole numbers', () => {
		expect(formatKcal(1540.4)).toBe('1,540');
		expect(formatKcal(0.4)).toBe('0');
		expect(formatGrams(52.6)).toBe('53 g');
		expect(formatGrams(1200)).toBe('1,200 g');
	});

	it('formats label values like a Nutrition Facts panel', () => {
		expect(formatNutrient(383.33, 'kcal')).toBe('383 kcal');
		expect(formatNutrient(4.26, 'g')).toBe('4.3 g');
		expect(formatNutrient(13.33, 'g')).toBe('13 g');
		expect(formatNutrient(0, 'g')).toBe('0 g');
		expect(formatNutrient(500.4, 'mg')).toBe('500 mg');
		expect(formatNutrient(0.73, 'mg')).toBe('0.7 mg');
		expect(formatNutrient(2.5, 'µg')).toBe('3 µg');
		expect(formatNutrient(1250, 'mg')).toBe('1,250 mg');
	});
});
