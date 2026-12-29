/** Loads the stories from ./content and resolves them against the vocabulary. */
import { and, eq, inArray } from 'drizzle-orm';
import { db } from '#lib/server/db/index.js';
import {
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
import lexicon from './lexicon.json';
import {
	buildVocabIndex,
	parseSentence,
	parseTranslation,
	type Lexicon,
	type ResolvedToken,
	type VocabIndex
} from '#lib/stories/markup.js';

const log = createLogger('stories');

const modules = import.meta.glob<StoryFile>('./content/*.json', {
	eager: true,
	import: 'default'
});
const files = new Map(
	Object.entries(modules).map(([path, story]) => [path.replace(/^.*\/|\.json$/g, ''), story])
);

export type ResolvedChapter = {
	title: StoryTitle | null;
	paragraphs: StorySentence[][];
	questions: StoryQuestion[];
};

export type ResolvedStory = {
	id: string;
	title: StoryTitle;
	hskLevel: number;
	description: string;
	chapters: ResolvedChapter[];
	/** Every vocabulary word that occurs in the story */
	vocab: Map<number, StoryVocab>;
};

export type StorySummary = Pick<ResolvedStory, 'id' | 'title' | 'hskLevel' | 'description'> & {
	chapterCount: number;
	characters: number;
	/** Distinct words except names, with how often they occur */
	words: { word: StoryWord; count: number }[];
};

async function loadVocabIndex(): Promise<VocabIndex> {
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

function resolveStory(id: string, file: StoryFile, vocabIndex: VocabIndex): ResolvedStory {
	const words: Lexicon = { ...lexicon, ...file.words };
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
	const file = files.get(id);
	if (!file) return null;
	try {
		return resolveStory(id, file, vocabIndex);
	} catch (err) {
		log.error('story cannot be shown, run scripts/check-stories.ts', { storyId: id, err });
		return null;
	}
}

export async function getStory(id: string): Promise<ResolvedStory | null> {
	return files.has(id) ? tryResolveStory(id, await loadVocabIndex()) : null;
}

export function chapterCount(id: string): number {
	return files.get(id)?.chapters.length ?? 0;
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
		chapterCount: story.chapters.length,
		characters: tokens.reduce((n, t) => n + t.text.length, 0),
		words: [...words.values()]
	};
}

let summaries: StorySummary[] | undefined;

/** All stories, easiest and shortest first. Computed once: neither content nor word ids change. */
export async function listStories(): Promise<StorySummary[]> {
	if (!summaries) {
		const vocabIndex = await loadVocabIndex();
		summaries = [...files.keys()]
			.map((id) => tryResolveStory(id, vocabIndex))
			.filter((story) => story !== null)
			.map(summarize)
			.sort((a, b) => a.hskLevel - b.hskLevel || a.characters - b.characters);
	}
	return summaries;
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

/** All stories with the progress of the user, and the one to read next */
export async function listStoriesFor(userId: number) {
	const [all, states, finished] = await Promise.all([
		listStories(),
		getWordStates(userId),
		getFinishedChapters(userId)
	]);

	const stories = all.map(({ words, ...story }) => {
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
	const open = stories.filter((s) => !s.done);
	// Of equally known stories, the easiest one stays first
	const byKnown = open.toSorted((a, b) => b.known - a.known);
	const recommended =
		open.find((s) => s.chaptersDone > 0) ??
		byKnown.findLast((s) => s.known >= COMFORTABLE) ??
		byKnown[0];

	return { stories, recommendedId: recommended?.id ?? null };
}

export type StoryListItem = Awaited<ReturnType<typeof listStoriesFor>>['stories'][number];
