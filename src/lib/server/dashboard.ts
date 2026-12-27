/** What a signed-in user sees first: where they are and what to do next. */
import { and, desc, eq, gte, sql } from 'drizzle-orm';
import { db } from '#lib/server/db/index.js';
import { userWordState, vocabulary } from '#lib/server/db/schema.js';
import { listStoriesFor } from '#lib/server/stories/index.js';

const DAY_MS = 24 * 60 * 60 * 1000;
/** From this many mistakes on, a word is worth a look outside of practice. */
const HARD_FROM = 3;
const MAX_HARD_WORDS = 6;

export async function getDashboard(userId: number) {
	const ofUser = and(eq(userWordState.vocabId, vocabulary.id), eq(userWordState.userId, userId));

	const [rows, [week], [last], hardWords, { stories, recommendedId }] = await Promise.all([
		db
			.select({
				level: vocabulary.hskLevel,
				total: sql<number>`count(*)`,
				learned: sql<number>`sum(coalesce(${userWordState.learned}, 0))`,
				hanzi: sql<number>`sum(coalesce(${userWordState.learned} and ${userWordState.hanziLearned}, 0))`
			})
			.from(vocabulary)
			.leftJoin(userWordState, ofUser)
			.groupBy(vocabulary.hskLevel)
			.orderBy(vocabulary.hskLevel),
		db
			.select({ learned: sql<number>`count(*)` })
			.from(userWordState)
			.where(
				and(
					eq(userWordState.userId, userId),
					eq(userWordState.learned, true),
					gte(userWordState.learnedAt, new Date(Date.now() - 7 * DAY_MS))
				)
			),
		db
			.select({ level: vocabulary.hskLevel })
			.from(userWordState)
			.innerJoin(vocabulary, eq(vocabulary.id, userWordState.vocabId))
			.where(eq(userWordState.userId, userId))
			.orderBy(
				desc(
					sql`max(coalesce(${userWordState.seenAt}, 0), coalesce(${userWordState.learnedAt}, 0))`
				)
			)
			.limit(1),
		db
			.select({
				id: vocabulary.id,
				hanzi: vocabulary.hanzi,
				pinyin: vocabulary.pinyin,
				english: vocabulary.english,
				hskLevel: vocabulary.hskLevel,
				mistakeCount: userWordState.mistakeCount
			})
			.from(userWordState)
			.innerJoin(vocabulary, eq(vocabulary.id, userWordState.vocabId))
			.where(
				and(
					eq(userWordState.userId, userId),
					eq(userWordState.learned, false),
					gte(userWordState.mistakeCount, HARD_FROM)
				)
			)
			.orderBy(desc(userWordState.mistakeCount))
			.limit(MAX_HARD_WORDS),
		listStoriesFor(userId)
	]);

	const levels = rows.map(({ level, total, learned, hanzi }) => ({
		level,
		total,
		learned,
		counts: { new: total - learned, pinyin: learned - hanzi, hanzi }
	}));

	// Go on where the user was last. When that level is complete, take the next open one.
	const open = levels.filter(({ total, learned }) => learned < total);
	const current =
		open.find(({ level }) => level === last?.level) ??
		open.find(({ level }) => level > (last?.level ?? 0)) ??
		open[0];

	return {
		levels,
		currentLevel: current?.level ?? null,
		learnedThisWeek: week.learned,
		hardWords,
		story: stories.find(({ id }) => id === recommendedId) ?? null
	};
}

export type DashboardData = Awaited<ReturnType<typeof getDashboard>>;
