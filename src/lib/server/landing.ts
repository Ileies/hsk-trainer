/** What the public start page shows about the app: real words and a real story from this database. */
import { inArray, like, lte, or } from 'drizzle-orm';
import { db } from '#lib/server/db/index.js';
import { vocabulary } from '#lib/server/db/schema.js';
import { getStory } from '#lib/server/stories/index.js';

/** Words per level in the lists of HSK 2.0, 5,000 in total. The database has 3 less: they were duplicates. */
const OFFICIAL_COUNTS = [150, 150, 300, 600, 1300, 2500];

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
	const [rows, mapWords, story] = await Promise.all([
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
		getStory(STORY_ID)
	]);

	const words = new Map(rows.map((row) => [row.hanzi, row]));

	return {
		levels: OFFICIAL_COUNTS.map((total, i) => ({
			level: i + 1,
			total,
			samples: SAMPLES[i].flatMap((hanzi) => words.get(hanzi) ?? [])
		})),
		mapWords,
		story: story && {
			title: story.title,
			hskLevel: story.hskLevel,
			sentences: story.chapters[0].paragraphs.flat().slice(0, STORY_SENTENCES)
		}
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
