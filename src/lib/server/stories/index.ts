/** Loads the stories from ./content and resolves them against the vocabulary. */
import { and, eq, inArray } from 'drizzle-orm';
import { db } from '#lib/server/db/index.js';
import { userStoryProgress, userWordState, vocabulary } from '#lib/server/db/schema.js';
import { createLogger } from '#lib/server/logger.js';
import {
	titleOf,
	type StoryQuestion,
	type StorySentence,
	type StoryTitle,
	type StoryToken,
	type StoryVocab,
	type WordState
} from '#lib/stories.js';
import type { StoryFile, StoryLine } from './format.js';
import lexicon from './lexicon.json';
import {
	buildVocabIndex,
	parseSentence,
	type Lexicon,
	type ResolvedToken,
	type VocabIndex
} from './markup.js';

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
	/** Distinct words that consist of vocabulary, with how often they occur */
	words: { vocabIds: number[]; count: number }[];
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
	const resolveLine = (line: StoryLine): StorySentence => ({
		tokens: parseSentence(line.zh, vocabIndex, words).map(toClientToken),
		english: line.en
	});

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
	for (const { vocabIds } of tokens) {
		if (vocabIds.length === 0) continue;
		const word = words.get(vocabIds.join()) ?? { vocabIds, count: 0 };
		word.count++;
		words.set(vocabIds.join(), word);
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
export async function getWordStates(
	userId: number,
	vocabIds?: number[]
): Promise<Record<number, WordState>> {
	const rows = await db
		.select({
			vocabId: userWordState.vocabId,
			learned: userWordState.learned,
			hanziLearned: userWordState.hanziLearned
		})
		.from(userWordState)
		.where(
			and(
				eq(userWordState.userId, userId),
				vocabIds ? inArray(userWordState.vocabId, vocabIds) : undefined
			)
		);
	return Object.fromEntries(
		rows.map(({ vocabId, learned, hanziLearned }) => [vocabId, { learned, hanziLearned }])
	);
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
