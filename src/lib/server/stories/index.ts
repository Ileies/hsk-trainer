/** Loads the stories (./content and the ones written in the app) and resolves them against the vocabulary. */
import { and, desc, eq, inArray, isNotNull } from 'drizzle-orm';
import { db } from '#lib/server/db/index.js';
import {
	stories,
	userStoryProgress,
	userStoryWord,
	userWordState,
	vocabulary
} from '#lib/server/db/schema.js';
import { createLogger } from '#lib/server/logger.js';
import {
	isName,
	masteryOf,
	titleOf,
	wordKey,
	type StoryQuestion,
	type StorySentence,
	type StoryTitle,
	type StoryToken,
	type StoryVocab,
	type StoryWord,
	type WordStates
} from '#lib/stories.js';
import type { StoryFile, StoryLine } from '#lib/stories/format.js';
import lexiconFile from './lexicon.json';
import {
	buildVocabIndex,
	parseSentence,
	parseTranslation,
	type Lexicon,
	type ResolvedToken,
	type VocabIndex
} from '#lib/stories/markup.js';

const log = createLogger('stories');

export const appLexicon: Lexicon = lexiconFile;

const modules = import.meta.glob<StoryFile>('./content/*.json', {
	eager: true,
	import: 'default'
});
const files = new Map(
	Object.entries(modules).map(([path, story]) => [path.replace(/^.*\/|\.json$/g, ''), story])
);

/** The stories of the app, or those of the community */
export type Shelf = 'official' | 'community';

type Published = {
	file: StoryFile;
	official: boolean;
	/** Null for a story that comes with the app */
	authorId: number | null;
	authorName: string;
};

export function bundledStory(id: string): StoryFile | undefined {
	return files.get(id);
}

/** What readers get: the published version from the database, else the file. */
function findPublished(id: string): Published | null {
	const row = db
		.select({
			file: stories.content,
			official: stories.official,
			authorId: stories.authorId,
			authorName: stories.authorName
		})
		.from(stories)
		.where(and(eq(stories.id, id), isNotNull(stories.publishedAt)))
		.get();
	if (row) return row;
	const file = files.get(id);
	return file ? { file, official: true, authorId: null, authorName: '' } : null;
}

export type ResolvedChapter = {
	title: StoryTitle | null;
	paragraphs: StorySentence[][];
	questions: StoryQuestion[];
};

export type ResolvedStory = Omit<Published, 'file'> & {
	id: string;
	title: StoryTitle;
	hskLevel: number;
	description: string;
	chapters: ResolvedChapter[];
	/** Every vocabulary word that occurs in the story */
	vocab: Map<number, StoryVocab>;
};

export type StorySummary = Pick<
	ResolvedStory,
	'id' | 'title' | 'hskLevel' | 'description' | 'authorName'
> & {
	chapterCount: number;
	characters: number;
	/** Distinct words except names, with how often they occur */
	words: { word: StoryWord; count: number }[];
};

export async function loadVocabIndex(): Promise<VocabIndex> {
	const rows = await db
		.select({
			id: vocabulary.id,
			hanzi: vocabulary.hanzi,
			pinyin: vocabulary.pinyin,
			english: vocabulary.english,
			hskLevel: vocabulary.hskLevel
		})
		.from(vocabulary);
	return buildVocabIndex(rows);
}

function resolveStory(
	id: string,
	{ file, ...published }: Published,
	vocabIndex: VocabIndex
): ResolvedStory {
	const words: Lexicon = { ...appLexicon, ...file.words };
	const vocab = new Map<number, StoryVocab>();

	const toClientToken = ({ vocab: tokenVocab, ...token }: ResolvedToken): StoryToken => {
		for (const word of tokenVocab) vocab.set(word.id, word);
		return token;
	};
	const resolveLine = (line: StoryLine): StorySentence => {
		const tokens = parseSentence(line.zh, vocabIndex, words).map(toClientToken);
		return { tokens, ...parseTranslation(line.en, tokens) };
	};

	return {
		...published,
		id,
		title: titleOf(resolveLine(file.title)),
		hskLevel: file.hskLevel,
		description: file.description,
		chapters: file.chapters.map((chapter) => ({
			title: chapter.title ? titleOf(resolveLine(chapter.title)) : null,
			paragraphs: chapter.paragraphs.map((paragraph) => paragraph.map(resolveLine)),
			questions: chapter.questions
		})),
		vocab
	};
}

/** The story, or null when it does not exist or does not fit the vocabulary in this database. */
function tryResolveStory(id: string, vocabIndex: VocabIndex): ResolvedStory | null {
	const published = findPublished(id);
	if (!published) return null;
	try {
		return resolveStory(id, published, vocabIndex);
	} catch (err) {
		log.error('story cannot be shown, open it in the writer or run scripts/check-stories.ts', {
			storyId: id,
			err
		});
		return null;
	}
}

export async function getStory(id: string): Promise<ResolvedStory | null> {
	return tryResolveStory(id, await loadVocabIndex());
}

export function chapterCount(id: string): number {
	return findPublished(id)?.file.chapters.length ?? 0;
}

function summarize(story: ResolvedStory): StorySummary {
	const tokens = story.chapters.flatMap((c) => c.paragraphs.flat().flatMap((s) => s.tokens));
	const words = new Map<string, StorySummary['words'][number]>();
	for (const token of tokens) {
		if (isName(token)) continue;
		const key = token.isVocab ? token.vocabIds.join() : wordKey(token);
		const entry = words.get(key) ?? { word: token, count: 0 };
		entry.count++;
		words.set(key, entry);
	}
	return {
		id: story.id,
		title: story.title,
		hskLevel: story.hskLevel,
		description: story.description,
		authorName: story.authorName,
		chapterCount: story.chapters.length,
		characters: tokens.reduce((n, t) => n + t.text.length, 0),
		words: [...words.values()]
	};
}

/** Computed once per story, until `forgetStory`. Null when it cannot be shown. */
const summaries = new Map<string, StorySummary | null>();

/** To be called after every change of a story in the database. */
export function forgetStory(id: string): void {
	summaries.delete(id);
}

/** All published stories: those of the app from easy to hard, those of the community newest first. */
export async function listStories(shelf: Shelf): Promise<StorySummary[]> {
	const isOfficial = shelf === 'official';
	const written = db
		.select({ id: stories.id })
		.from(stories)
		.where(and(isNotNull(stories.publishedAt), eq(stories.official, isOfficial)))
		.orderBy(desc(stories.publishedAt), stories.id)
		.all()
		.map(({ id }) => id);
	const ids = [...new Set([...(isOfficial ? files.keys() : []), ...written])];

	const missing = ids.filter((id) => !summaries.has(id));
	if (missing.length > 0) {
		const vocabIndex = await loadVocabIndex();
		// Without a pause in between: a change made during one would be lost
		for (const id of missing) {
			const story = tryResolveStory(id, vocabIndex);
			summaries.set(id, story && summarize(story));
		}
	}

	const list = ids.map((id) => summaries.get(id)).filter((story) => story != null);
	return isOfficial
		? list.sort((a, b) => a.hskLevel - b.hskLevel || a.characters - b.characters)
		: list;
}

/** What the user knows. Words without an entry are new. */
export async function getWordStates(userId: number, vocabIds?: number[]): Promise<WordStates> {
	const [vocabRows, storyRows] = await Promise.all([
		db
			.select({
				key: userWordState.vocabId,
				learned: userWordState.learned,
				hanziLearned: userWordState.hanziLearned
			})
			.from(userWordState)
			.where(
				and(
					eq(userWordState.userId, userId),
					vocabIds ? inArray(userWordState.vocabId, vocabIds) : undefined
				)
			),
		db
			.select({
				key: userStoryWord.word,
				learned: userStoryWord.learned,
				hanziLearned: userStoryWord.hanziLearned
			})
			.from(userStoryWord)
			.where(eq(userStoryWord.userId, userId))
	]);
	return Object.fromEntries([...vocabRows, ...storyRows].map(({ key, ...state }) => [key, state]));
}

/** Finished chapters (0-based) per story */
export async function getFinishedChapters(userId: number): Promise<Map<string, number[]>> {
	const rows = await db
		.select({ storyId: userStoryProgress.storyId, chapter: userStoryProgress.chapter })
		.from(userStoryProgress)
		.where(eq(userStoryProgress.userId, userId));
	const finished = new Map<string, number[]>();
	for (const { storyId, chapter } of rows) {
		finished.set(storyId, [...(finished.get(storyId) ?? []), chapter]);
	}
	return finished;
}

/** Below this share of known words, reading turns into looking things up. */
const COMFORTABLE = 0.85;

/** All stories of a shelf with the progress of the user, and the one to read next */
export async function listStoriesFor(userId: number, shelf: Shelf = 'official') {
	const [all, states, finished] = await Promise.all([
		listStories(shelf),
		getWordStates(userId),
		getFinishedChapters(userId)
	]);

	const list = all.map(({ words, ...story }) => {
		// Running words at each step
		const counts = { new: 0, pinyin: 0, hanzi: 0 };
		for (const { word, count } of words) counts[masteryOf(word, states)] += count;
		const known = counts.pinyin + counts.hanzi;
		const chaptersDone = (finished.get(story.id) ?? []).filter(
			(chapter) => chapter < story.chapterCount
		).length;
		return {
			...story,
			counts,
			known: known / (known + counts.new || 1),
			newWords: words.filter((w) => masteryOf(w.word, states) === 'new').length,
			chaptersDone,
			done: chaptersDone === story.chapterCount
		};
	});

	// Next up: a started story, else the one that teaches most while still being comfortable to read,
	// else the easiest one.
	const open = list.filter((s) => !s.done);
	// Of equally known stories, the easiest one stays first
	const byKnown = open.toSorted((a, b) => b.known - a.known);
	const recommended =
		open.find((s) => s.chaptersDone > 0) ??
		byKnown.findLast((s) => s.known >= COMFORTABLE) ??
		byKnown[0];

	return { stories: list, recommendedId: recommended?.id ?? null };
}

export type StoryListItem = Awaited<ReturnType<typeof listStoriesFor>>['stories'][number];
