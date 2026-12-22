import { and, eq, isNull, lt, ne, or, sql } from 'drizzle-orm';
import { getDb, type Db } from './db';
import { importUsage } from './db/schema';

/** AI-parsed imports allowed per user per UTC day. Structured-data imports are free. */
export const DAILY_AI_IMPORTS = 20;

/** AI food matching runs allowed per user per UTC day (imports and "Match with AI" together). */
export const DAILY_AI_MATCHES = 50;

/** Food label photos read by AI per user per UTC day. */
export const DAILY_LABEL_READS = 20;

/** Minimum time between two imports by the same user, of any source, label reads included. */
export const COOLDOWN_SECONDS = 10;

// Computed in SQL so the app server's clock and time zone never matter.
const today = sql`(now() at time zone 'utc')::date`;

/**
 * Per-user import limits, kept in Postgres so they survive restarts and hold across instances.
 * Each check is one statement, so parallel requests cannot get past either limit.
 */
export const makeImportUsage = (db: Db) => ({
	/**
	 * Starts an import if the user's last one was at least COOLDOWN_SECONDS ago, and moves their
	 * counter to today. False means "too soon": nothing was started.
	 */
	async startImport(userId: string): Promise<boolean> {
		const rows = await db
			.insert(importUsage)
			.values({ userId, day: sql`${today}`, aiCount: 0, lastImportAt: sql`now()` })
			.onConflictDoUpdate({
				target: importUsage.userId,
				set: {
					lastImportAt: sql`now()`,
					day: sql`${today}`,
					aiCount: sql`case when ${importUsage.day} = ${today} then ${importUsage.aiCount} else 0 end`
				},
				setWhere: lt(
					importUsage.lastImportAt,
					sql`now() - make_interval(secs => ${COOLDOWN_SECONDS})`
				)
			})
			.returning({ aiCount: importUsage.aiCount });
		return rows.length > 0;
	},

	/** Takes one of today's AI imports. False when the daily limit is reached. Call after startImport. */
	async reserveAi(userId: string): Promise<boolean> {
		// The day is moved forward here too, so an import started just before midnight UTC
		// takes its slot from the new day instead of being refused.
		const rows = await db
			.update(importUsage)
			.set({
				aiCount: sql`case when ${importUsage.day} = ${today} then ${importUsage.aiCount} + 1 else 1 end`,
				day: sql`${today}`
			})
			.where(
				and(
					eq(importUsage.userId, userId),
					or(ne(importUsage.day, today), lt(importUsage.aiCount, DAILY_AI_IMPORTS))
				)
			)
			.returning({ aiCount: importUsage.aiCount });
		return rows.length > 0;
	},

	/** Gives back a reserved AI import whose request never reached the model. */
	async refundAi(userId: string): Promise<void> {
		await db
			.update(importUsage)
			.set({ aiCount: sql`greatest(${importUsage.aiCount} - 1, 0)` })
			.where(and(eq(importUsage.userId, userId), eq(importUsage.day, today)));
	},

	/**
	 * Takes one of today's AI matching runs. False when the cap is reached. Needs the user's
	 * `import_usage` row, so call it after startImport. Kept apart from the AI import count.
	 */
	async reserveMatch(userId: string): Promise<boolean> {
		const rows = await db
			.update(importUsage)
			.set({
				matchCount: sql`case when ${importUsage.matchDay} = ${today} then ${importUsage.matchCount} + 1 else 1 end`,
				matchDay: sql`${today}`
			})
			.where(
				and(
					eq(importUsage.userId, userId),
					or(
						isNull(importUsage.matchDay),
						ne(importUsage.matchDay, today),
						lt(importUsage.matchCount, DAILY_AI_MATCHES)
					)
				)
			)
			.returning({ matchCount: importUsage.matchCount });
		return rows.length > 0;
	},

	/** Gives back a matching run whose request never reached the model. */
	async refundMatch(userId: string): Promise<void> {
		await db
			.update(importUsage)
			.set({ matchCount: sql`greatest(${importUsage.matchCount} - 1, 0)` })
			.where(and(eq(importUsage.userId, userId), eq(importUsage.matchDay, today)));
	},

	/**
	 * Takes one of today's label reads. False when the daily limit is reached. Needs the user's
	 * `import_usage` row, so call it after startImport. Kept apart from the other two counts.
	 */
	async reserveLabel(userId: string): Promise<boolean> {
		const rows = await db
			.update(importUsage)
			.set({
				labelCount: sql`case when ${importUsage.labelDay} = ${today} then ${importUsage.labelCount} + 1 else 1 end`,
				labelDay: sql`${today}`
			})
			.where(
				and(
					eq(importUsage.userId, userId),
					or(
						isNull(importUsage.labelDay),
						ne(importUsage.labelDay, today),
						lt(importUsage.labelCount, DAILY_LABEL_READS)
					)
				)
			)
			.returning({ labelCount: importUsage.labelCount });
		return rows.length > 0;
	},

	/** Gives back a label read whose request never reached the model. */
	async refundLabel(userId: string): Promise<void> {
		await db
			.update(importUsage)
			.set({ labelCount: sql`greatest(${importUsage.labelCount} - 1, 0)` })
			.where(and(eq(importUsage.userId, userId), eq(importUsage.labelDay, today)));
	},

	/** Label reads the user has left today. */
	async labelsLeftToday(userId: string): Promise<number> {
		const [row] = await db
			.select({ labelCount: importUsage.labelCount })
			.from(importUsage)
			.where(and(eq(importUsage.userId, userId), eq(importUsage.labelDay, today)))
			.limit(1);
		return Math.max(DAILY_LABEL_READS - (row?.labelCount ?? 0), 0);
	},

	/** AI imports the user has left today. */
	async remainingToday(userId: string): Promise<number> {
		const [row] = await db
			.select({ aiCount: importUsage.aiCount })
			.from(importUsage)
			.where(and(eq(importUsage.userId, userId), eq(importUsage.day, today)))
			.limit(1);
		return Math.max(DAILY_AI_IMPORTS - (row?.aiCount ?? 0), 0);
	}
});

export type ImportUsage = ReturnType<typeof makeImportUsage>;

export const getImportUsage = (): ImportUsage => makeImportUsage(getDb());
