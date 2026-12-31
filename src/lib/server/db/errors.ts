/** The Postgres error code behind an error, however deeply the driver wrapped it. */
export const pgErrorCode = (error: unknown): string | null => {
	for (let e = error, depth = 0; e && depth < 5; e = (e as { cause?: unknown }).cause, depth++) {
		const code = (e as { code?: unknown }).code;
		if (typeof code === 'string' && /^[0-9A-Z]{5}$/.test(code)) return code;
	}
	return null;
};

export const PG = {
	foreignKeyViolation: '23503',
	divisionByZero: '22012',
	deadlock: '40P01'
} as const;
