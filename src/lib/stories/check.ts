/**
 * What is still wrong with a story. Pure module: the story writer shows the problems while somebody
 * writes, the server refuses to publish a story with errors, scripts/check-stories.ts accepts none.
 */
import type { StoryFile, StoryLine } from './format.js';
import {
	parseSentence,
	parseTranslation,
	type Lexicon,
	type ResolvedToken,
	type VocabIndex
} from './markup.js';

/**
 * Share of running words that may be harder than the story's level. They are always glossed.
 * Level 6 has more room: its word list ends there, but real prose does not.
 */
const maxHardShare = (hskLevel: number) => (hskLevel === 6 ? 0.2 : 0.125);
export const MAX_GLOSS_LENGTH = 22;
/** Share of the Chinese words, without grammar words, that the translation must link to. */
const MIN_LINKED_SHARE = 0.8;

/** Where a problem is. `line` counts all sentences of a chapter. */
export type Place =
	| { part: 'story' | 'title' }
	| { part: 'chapter' | 'chapterTitle' | 'questions'; chapter: number }
	| { part: 'line'; chapter: number; line: number };

export type Problem = {
	/** The reader cannot show a story with errors. Hints are about a good story. */
	level: 'error' | 'hint';
	text: string;
	at: Place;
};

export type CheckedLine = {
	line: StoryLine;
	at: Place;
	/** Empty when the sentence cannot be read */
	tokens: ResolvedToken[];
	/** Words without a link, except grammar words */
	unlinked: ResolvedToken[];
};

export type StoryReport = {
	problems: Problem[];
	/** Titles and sentences in the order of the story */
	lines: CheckedLine[];
	characters: number;
	/** Different words of the text */
	words: number;
	linkedShare: number;
	/** Words above the level, with how often they occur */
	hardWords: Map<string, number>;
};

const messageOf = (err: unknown) => (err instanceof Error ? err.message : String(err));
const percent = (share: number) => `${Math.round(share * 100)}%`;

export function checkStory(story: StoryFile, vocab: VocabIndex, appLexicon: Lexicon): StoryReport {
	const lexicon = { ...appLexicon, ...story.words };
	const problems: Problem[] = [];
	const lines: CheckedLine[] = [];
	const hardWords = new Map<string, number>();
	const seen = new Set<string>();
	let running = 0;
	let characters = 0;
	let linkable = 0;
	let linked = 0;

	const add = (level: Problem['level'], at: Place, text: string) =>
		problems.push({ level, text, at });

	/** The words without a link. Only the sentences of the text have links. */
	const checkLinks = ({ en }: StoryLine, at: Place, tokens: ResolvedToken[]): ResolvedToken[] => {
		let mix;
		try {
			({ mix } = parseTranslation(en, tokens));
		} catch (err) {
			add('error', at, messageOf(err));
			return [];
		}
		const linkedTokens = new Set(mix.flatMap((part) => part.tokens));
		if (linkedTokens.size === 0) add('error', at, 'No English word is linked to a Chinese one');
		if (/[,;:!?]\p{L}/u.test(mix.map((part) => part.text).join(''))) {
			add('hint', at, 'A space is missing after a punctuation mark');
		}
		mix.forEach(({ text, tokens: own }, i) => {
			if (own.length === 0) return;
			const before = mix[i - 1]?.text.at(-1) ?? '';
			const after = mix[i + 1]?.text[0] ?? '';
			if (/\p{L}/u.test(before + after))
				add('hint', at, `Only a part of a word is linked: "${text}"`);
		});
		// Meanings in square brackets mark grammar words, which English has no word for
		const content = tokens.map((t, i) => ({ t, i })).filter(({ t }) => !t.gloss.startsWith('['));
		const unlinked = content.filter(({ i }) => !linkedTokens.has(i)).map(({ t }) => t);
		linkable += content.length;
		linked += content.length - unlinked.length;
		return unlinked;
	};

	const checkLine = (line: StoryLine, at: Place) => {
		const isText = at.part === 'line';
		const checked: CheckedLine = { line, at, tokens: [], unlinked: [] };
		lines.push(checked);
		if (!line.zh.trim()) return add('error', at, 'The Chinese is missing');
		if (!line.en.trim()) add('error', at, 'The translation is missing');
		if (/[—–]/.test(line.zh + line.en)) add('hint', at, 'Dashes are hard to read here');
		let tokens;
		try {
			tokens = parseSentence(line.zh, vocab, lexicon);
		} catch (err) {
			return add('error', at, messageOf(err));
		}
		checked.tokens = tokens;
		if (isText && !/[。！？…：][”’]*$/.test(line.zh.trim())) {
			add('hint', at, 'There is no punctuation mark at the end');
		}
		if (isText && line.en.trim()) checked.unlinked = checkLinks(line, at, tokens);
		for (const token of tokens) {
			const isName = /^\p{Lu}/u.test(token.pinyin) && token.vocabIds.length === 0;
			if (!token.gloss && !isName) add('error', at, `"${token.text}" has no meaning`);
			if (token.gloss.length > MAX_GLOSS_LENGTH) {
				add('hint', at, `This meaning is long: "${token.gloss}"`);
			}
			if (!isText) continue;
			running++;
			characters += token.text.length;
			seen.add(token.text);
			const level = Math.max(0, ...token.vocab.map((w) => w.hskLevel));
			if (!isName && (level > story.hskLevel || token.vocab.length === 0)) {
				hardWords.set(token.text, (hardWords.get(token.text) ?? 0) + 1);
			}
		}
	};

	checkLine(story.title, { part: 'title' });
	if (!(story.hskLevel >= 1 && story.hskLevel <= 6)) {
		add('error', { part: 'story' }, 'The HSK level is missing');
	}
	if (!story.description.trim()) add('error', { part: 'story' }, 'The description is missing');

	story.chapters.forEach((chapter, c) => {
		const sentences = chapter.paragraphs.flat();
		if (chapter.title) checkLine(chapter.title, { part: 'chapterTitle', chapter: c });
		else if (story.chapters.length > 1) {
			add('error', { part: 'chapterTitle', chapter: c }, 'The chapter has no title');
		}
		if (sentences.length === 0) {
			add('error', { part: 'chapter', chapter: c }, 'The chapter has no sentences');
		}
		sentences.forEach((line, i) => checkLine(line, { part: 'line', chapter: c, line: i }));

		const at: Place = { part: 'questions', chapter: c };
		if (chapter.questions.length === 0) add('hint', at, 'The chapter has no questions');
		for (const { question, options, answer } of chapter.questions) {
			if (!question.trim()) add('error', at, 'A question has no text');
			else if (options.length < 2 || options.some((option) => !option.trim())) {
				add('error', at, `An answer is missing: "${question}"`);
			} else if (!options[answer]) add('error', at, `No answer is marked as right: "${question}"`);
			else if (new Set(options).size !== options.length) {
				add('error', at, `Two answers are the same: "${question}"`);
			}
		}
	});
	if (story.chapters.length === 0) add('error', { part: 'story' }, 'The story has no text');

	const hardShare = [...hardWords.values()].reduce((sum, n) => sum + n, 0) / (running || 1);
	if (hardShare > maxHardShare(story.hskLevel)) {
		const text = `${percent(hardShare)} of the words are above HSK ${story.hskLevel}`;
		add('hint', { part: 'story' }, text);
	}
	const linkedShare = linkable > 0 ? linked / linkable : 1;
	if (linkedShare < MIN_LINKED_SHARE) {
		const text = `Only ${percent(linkedShare)} of the Chinese words are linked to the translation`;
		add('hint', { part: 'story' }, text);
	}

	return { problems, lines, characters, words: seen.size, linkedShare, hardWords };
}
