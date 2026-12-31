/** About what fits across a week grid entry at its narrowest, remove button included, in lower-case letters. */
const MAX_WHOLE = 14;

/** The spaces, brackets, commas and hyphens around a word. */
const EDGES = /^[\s\p{P}]+|[\s\p{P}]+$/gu;

/** Capitals, m and w are wider, so those after the first letter count for more. */
const width = (word: string) =>
	word.length + 0.4 * (word.slice(1).match(/[\p{Lu}mw]/gu)?.length ?? 0);

/** A run the browser keeps together: it breaks after spaces, and after a hyphen before a letter. */
const RUN = /(?:[^ \t\r\n-]|-(?!\p{L}))*(?:-(?=\p{L})|[ \t\r\n]+|$)/gu;

/**
 * Splits text where the browser may break a line and marks the runs too long for a week grid
 * column. Only those may be broken: a plain CSS break rule there would also split ordinary words
 * such as "Strawberries". The parts always join back to the text.
 */
export const wordParts = (text: string): { text: string; long: boolean }[] =>
	(text.match(RUN) ?? [])
		.filter((part) => part !== '')
		.map((part) => ({ text: part, long: width(part.replace(EDGES, '')) > MAX_WHOLE }));
