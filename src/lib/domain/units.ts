const WEIGHT_UNITS_IN_GRAMS: Record<string, number> = {
	mg: 0.001,
	g: 1,
	kg: 1000,
	oz: 28.3495,
	lb: 453.592
};

/** US kitchen measures and metric volumes, in millilitres. */
const VOLUME_UNITS_IN_ML: Record<string, number> = {
	ml: 1,
	tsp: 4.92892,
	tbsp: 14.7868,
	'fl oz': 29.5735,
	cup: 236.588,
	pint: 473.176,
	quart: 946.353,
	l: 1000,
	gallon: 3785.41
};

/** Volume units offered for a food that has a weight for at least one volume. */
const OFFERED_VOLUMES = ['tsp', 'tbsp', 'cup', 'ml'];

const normalize = (unit: string) => unit.trim().toLowerCase().replace(/\.$/, '');

/** Grams per one of a weight unit, or null when the unit is not a weight. */
export const weightUnitGrams = (unit: string): number | null => {
	const key = normalize(unit);
	return Object.hasOwn(WEIGHT_UNITS_IN_GRAMS, key) ? WEIGHT_UNITS_IN_GRAMS[key] : null;
};

/** Millilitres per one of a volume unit, or null when the unit is not a volume. */
export const volumeUnitMl = (unit: string): number | null => {
	const key = normalize(unit);
	return Object.hasOwn(VOLUME_UNITS_IN_ML, key) ? VOLUME_UNITS_IN_ML[key] : null;
};

/**
 * Grams per one `key` worked out from another volume the food has a weight for: the one closest in
 * size, because spoon and cup weights of the same food differ a little (packing, rounding).
 */
const fromOtherVolume = (key: string, foodUnits: Record<string, number>): number | undefined => {
	if (!Object.hasOwn(VOLUME_UNITS_IN_ML, key)) return undefined;
	const ml = VOLUME_UNITS_IN_ML[key];
	const distance = (unit: string) => Math.abs(Math.log(VOLUME_UNITS_IN_ML[unit] / ml));
	const known = Object.keys(foodUnits).filter((u) => Object.hasOwn(VOLUME_UNITS_IN_ML, u));
	if (known.length === 0) return undefined;
	const closest = known.reduce((best, u) => (distance(u) < distance(best) ? u : best));
	return (foodUnits[closest] / VOLUME_UNITS_IN_ML[closest]) * ml;
};

/**
 * Converts a quantity to grams. Weight units convert directly; volume and count units
 * (cup, tbsp, each) need a per-food conversion from `foodUnits`. A volume the food does not list
 * is worked out from another volume it does.
 * Returns null when the unit is unknown for this food, so callers can flag it for review.
 */
export const toGrams = (
	quantity: number,
	unit: string | null,
	foodUnits: Record<string, number> = {}
): number | null => {
	const key = unit ? normalize(unit) : 'each';
	// Own keys only, so a unit such as "constructor" never reads an inherited property.
	const perUnit =
		weightUnitGrams(key) ??
		(Object.hasOwn(foodUnits, key) ? foodUnits[key] : fromOtherVolume(key, foodUnits));
	return perUnit === undefined ? null : quantity * perUnit;
};

/** The units to offer for a food: grams, its own, and the common volumes when one converts. */
export const offeredUnits = (foodUnits: string[]): string[] => {
	const own = foodUnits.filter((u) => u !== 'g');
	const hasVolume = own.some((u) => Object.hasOwn(VOLUME_UNITS_IN_ML, u));
	return ['g', ...own, ...(hasVolume ? OFFERED_VOLUMES.filter((u) => !own.includes(u)) : [])];
};
