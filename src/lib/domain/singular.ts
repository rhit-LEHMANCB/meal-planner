/** "eggs" → "egg", "berries" → "berry", "leaves" → "leaf": the singular, for comparing whole words. */
export const singular = (word: string): string => {
	const w = word.toLowerCase();
	if (w.length > 4 && /(oes|ches|shes|sses|xes)$/.test(w)) return w.slice(0, -2);
	if (w.length > 4 && w.endsWith('ies')) return `${w.slice(0, -3)}y`;
	if (/^(lea|loa|hal)ves$/.test(w)) return `${w.slice(0, -3)}f`;
	if (w.length > 3 && w.endsWith('s') && !/(ss|us|is)$/.test(w)) return w.slice(0, -1);
	return w;
};

/** One of a counted item: like `singular`, which alone would make "cookies" a "cooky". */
export const oneOf = (unit: string): string =>
	/(cook|brown|smooth|vegg)ies$/.test(unit) ? unit.slice(0, -1) : singular(unit);
