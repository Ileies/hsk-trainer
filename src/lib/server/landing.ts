/** What the public start page shows about the app: real words and a real story from this database. */
import { inArray, like, lte, or, sql } from 'drizzle-orm';
import { db } from '#lib/server/db/index.js';
import { vocabulary } from '#lib/server/db/schema.js';
import { getStory, listStories } from '#lib/server/stories/index.js';

/** The cards a visitor can try, by level. The first three also stand next to their level. */
const SAMPLES = [
	['茶', '猫', '电脑', '火车站'],
	['西瓜', '咖啡', '快乐', '手机'],
	['熊猫', '筷子', '马上', '啤酒'],
	['巧克力', '马虎', '钥匙', '幽默'],
	['彩虹', '蝴蝶', '影子'],
	['灯笼', '岁月', '良心']
];

/**
 * The map on the start page has all words with one of these, and the first two levels around them.
 * scripts/build-fonts.py reads this line.
 */
const MAP_CHARACTERS = '电机车火水心';

const STORY_ID = 'where-is-rice';
const STORY_SENTENCES = 9;

async function load() {
	const [totals, rows, mapWords, story, stories] = await Promise.all([
		db
			.select({ level: vocabulary.hskLevel, total: sql<number>`count(*)` })
			.from(vocabulary)
			.groupBy(vocabulary.hskLevel)
			.orderBy(vocabulary.hskLevel),
		db
			.select({
				hanzi: vocabulary.hanzi,
				pinyin: vocabulary.pinyin,
				pinyinPlain: vocabulary.pinyinPlain,
				english: vocabulary.english,
				hskLevel: vocabulary.hskLevel,
				exampleSentences: vocabulary.exampleSentences
			})
			.from(vocabulary)
			.where(inArray(vocabulary.hanzi, SAMPLES.flat())),
		db
			.select({
				id: vocabulary.id,
				hanzi: vocabulary.hanzi,
				pinyin: vocabulary.pinyin,
				english: vocabulary.english,
				hskLevel: vocabulary.hskLevel
			})
			.from(vocabulary)
			.where(
				or(
					lte(vocabulary.hskLevel, 2),
					...[...MAP_CHARACTERS].map((c) => like(vocabulary.hanzi, `%${c}%`))
				)
			),
		getStory(STORY_ID),
		listStories()
	]);

	const words = new Map(rows.map((row) => [row.hanzi, row]));

	return {
		totalWords: totals.reduce((sum, { total }) => sum + total, 0),
		levels: totals.map(({ level, total }) => ({
			level,
			total,
			samples: (SAMPLES[level - 1] ?? []).flatMap((hanzi) => words.get(hanzi) ?? [])
		})),
		mapWords,
		story: story && {
			title: story.title,
			hskLevel: story.hskLevel,
			sentences: story.chapters[0].paragraphs.flat().slice(0, STORY_SENTENCES)
		},
		storyCount: stories.length
	};
}

export type LandingData = Awaited<ReturnType<typeof load>>;

let cached: Promise<LandingData> | undefined;

/** Computed once: the page is public, so visitors and crawlers must not cost a query each. */
export function getLandingData(): Promise<LandingData> {
	cached ??= load().catch((err) => {
		cached = undefined;
		throw err;
	});
	return cached;
}
