// Weights and sizes the recipe itself states: "1 can (15 oz) beans", "2 large eggs". Pure.
import { normalizeUnit, parseAmount } from './ingredient-line';
import { singular } from './singular';
import { volumeUnitMl, weightUnitGrams } from './units';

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

/** A unit, or the start of a name such as "bags spinach", that is a container. */
const CONTAINER = new RegExp(`^(?:${CONTAINER_WORD})\\b`, 'i');

/** Heavier than any food for its volume: such a weight is a package's, not the amount's. */
const MAX_GRAMS_PER_ML = 1.6;

export interface WrittenAmount {
	quantity: number | null;
	unit: string | null;
	name: string | null;
	note?: string | null;
}

/**
 * The weight in grams that a row's note states, or null. A weight per container ("2 cans, 15 oz")
 * or marked "each" counts once per item; any other is the weight of the whole amount
 * ("2 cups, 240 g"). The size of the package an amount comes from ("3 tbsp, 6 oz can") is not its
 * weight.
 */
export const writtenGrams = (row: WrittenAmount): number | null => {
	const unit = row.unit?.trim() ?? '';
	const counted = unit === '' || normalizeUnit(unit) === 'each';
	const containers = CONTAINER.test(counted ? (row.name?.trim() ?? '') : unit);
	const ml = volumeUnitMl(normalizeUnit(unit) ?? unit);
	for (const segment of (row.note ?? '').split(/,(?!\d{3}\b)|[;()]|\s\/\s/)) {
		const match = segment.trim().match(WEIGHT_NOTE);
		if (!match) continue;
		const amount = parseAmount(match[1].replaceAll(',', ''));
		const perUnit = weightUnitGrams(normalizeUnit(match[2]) ?? match[2]);
		if (!amount || perUnit === null) continue;
		const grams = amount * perUnit;
		const scope = match[3]?.toLowerCase() ?? '';
		if (scope.endsWith('total')) return grams;
		const each = scope === 'each' || scope === 'apiece';
		if (scope !== '' && !each && !counted && !containers) continue;
		if (ml !== null && grams > (row.quantity ?? 1) * ml * MAX_GRAMS_PER_ML) continue;
		return grams * (scope !== '' || containers ? (row.quantity ?? 1) : 1);
	}
	return null;
};

const SIZE = String.raw`(?:extra[\s-]+)?(small|medium|large|jumbo)`;
const NAME_SIZE = new RegExp(`^${SIZE}\\b`, 'i');
/** A note is a size only on its own: "small dice" is how to cut it. */
const NOTE_SIZE = new RegExp(`^${SIZE}$`, 'i');

/** The size a counted row names, in its name or as a note: "large eggs" → "large". */
export const writtenSize = (row: WrittenAmount): string | null => {
	const unit = row.unit?.trim();
	if (unit && normalizeUnit(unit) !== 'each') return null;
	const inName = (row.name ?? '').trim().match(NAME_SIZE);
	if (inName) return inName[1].toLowerCase();
	for (const text of (row.note ?? '').split(/[,;()]/)) {
		const match = text.trim().match(NOTE_SIZE);
		if (match) return match[1].toLowerCase();
	}
	return null;
};

/**
 * The food unit a counted row names as its last word: "flour tortillas" → "tortilla", "garlic
 * cloves" → "clove". Only one-item units count: not a volume or weight ("peanut butter cups"), and
 * not a plural one ("ribs" is a whole rack). A large item has no such weight, because the unit
 * weighs an ordinary one.
 */
export const namedUnit = (row: WrittenAmount, foodUnits: string[]): string | null => {
	const unit = row.unit?.trim();
	if (unit && normalizeUnit(unit) !== 'each') return null;
	const size = writtenSize(row);
	if (size === 'large' || size === 'jumbo') return null;
	const last = (row.name ?? '')
		.split(/[,;(]/)[0]
		.toLowerCase()
		.match(/([\p{L}]+)[^\p{L}]*$/u)?.[1];
	if (!last) return null;
	const found = foodUnits.find((u) => u === singular(last) && singular(u) === u);
	if (!found || weightUnitGrams(found) !== null || volumeUnitMl(found) !== null) return null;
	return found;
};
