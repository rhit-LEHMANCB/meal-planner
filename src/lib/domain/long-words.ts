/** About what fits across a week grid column at its narrowest, in lower-case letters. */
const MAX_WHOLE = 14;

/** The spaces, brackets, commas and hyphens around a word. */
const EDGES = /^[\s\p{P}]+|[\s\p{P}]+$/gu;

/** Capitals are wider, so those after the first letter count for more. */
const width = (word: string) => word.length + 0.4 * (word.slice(1).match(/\p{Lu}/gu)?.length ?? 0);

/**
 * Splits text at its normal break points (after spaces and hyphens) and marks the words too long
 * for a week grid column. Only those may be broken: a plain CSS break rule there would also split
 * ordinary words such as "Strawberries". The parts always join back to the text.
 */
export const wordParts = (text: string): { text: string; long: boolean }[] =>
	(text.match(/[^\s-]+[\s-]*|^[\s-]+/g) ?? []).map((part) => ({
		text: part,
		long: width(part.replace(EDGES, '')) > MAX_WHOLE
	}));
