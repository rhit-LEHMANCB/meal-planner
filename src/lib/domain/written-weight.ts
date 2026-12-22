// Weights and sizes the recipe itself states: "1 can (15 oz) beans", "2 large eggs". Pure.
import { normalizeUnit, parseAmount } from './ingredient-line';
import { weightUnitGrams } from './units';

const AMOUNT = String.raw`\d{1,3}(?:,\d{3})+|\d+\s+\d+\/\d+|\d+\s*[½⅓⅔¼¾⅛⅜⅝⅞]|\d+\/\d+|\d*\.\d+|\d+|[½⅓⅔¼¾⅛⅜⅝⅞]`;
const WEIGHT_WORD = String.raw`g|gr|grams?|kg|kilograms?|kilos?|oz|ounces?|lbs?|pounds?`;
const CONTAINER_WORD = String.raw`cans?|tins?|jars?|packages?|pkgs?|packets?|bags?|box(?:es)?|bottles?|cartons?|containers?|pouch(?:es)?|tubs?|blocks?`;

/**
 * A note segment that is only a weight: "15 oz", "about 1 1/2 lbs", "15-ounce can", "6 oz each".
 * Anything more ("cut into 2 oz pieces") is not the ingredient's weight.
 */
const WEIGHT_NOTE = new RegExp(
	String.raw`^(?:about|approx\.?|approximately|around|roughly|~)?\s*(${AMOUNT})[\s-]*(${WEIGHT_WORD})\.?` +
		String.raw`(?:\s+(each|apiece|total|in total|(?:per\s+)?(?:${CONTAINER_WORD})))?$`,
	'i'
);

/** Units that hold a stated weight each: "2 cans (15 oz)" is 30 oz. */
const CONTAINER_UNIT = new RegExp(`^(?:${CONTAINER_WORD})$`, 'i');

export interface WrittenAmount {
	quantity: number | null;
	unit: string | null;
	name: string | null;
	note?: string | null;
}

/**
 * The weight in grams that a row's note states, or null. A weight per container ("2 cans, 15 oz")
 * or marked "each" counts once per item; any other is the weight of the whole amount
 * ("2 cups, 240 g").
 */
export const writtenGrams = (row: WrittenAmount): number | null => {
	for (const segment of (row.note ?? '').split(/,(?!\d{3}\b)|[;()]|\s\/\s/)) {
		const match = segment.trim().match(WEIGHT_NOTE);
		if (!match) continue;
		const amount = parseAmount(match[1].replaceAll(',', ''));
		const perUnit = weightUnitGrams(normalizeUnit(match[2]) ?? match[2]);
		if (!amount || perUnit === null) continue;
		const scope = match[3]?.toLowerCase() ?? '';
		const perItem =
			!scope.endsWith('total') && (scope !== '' || CONTAINER_UNIT.test(row.unit?.trim() ?? ''));
		return amount * perUnit * (perItem ? (row.quantity ?? 1) : 1);
	}
	return null;
};

const SIZE = /^(?:extra[\s-]+)?(small|medium|large|jumbo)\b/i;

/** The size a counted row names, in its name or as a note: "large eggs" → "large". */
export const writtenSize = (row: WrittenAmount): string | null => {
	const unit = row.unit?.trim();
	if (unit && normalizeUnit(unit) !== 'each') return null;
	for (const text of [row.name ?? '', ...(row.note ?? '').split(/[,;()]/)]) {
		const match = text.trim().match(SIZE);
		if (match) return match[1].toLowerCase();
	}
	return null;
};
