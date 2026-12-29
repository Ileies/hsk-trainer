/**
 * Turns the story markup into tokens. Pure module: used by the server, by the story writer in the
 * browser and by scripts/check-stories.ts.
 *
 * Markup of a Chinese sentence:
 *   我 喜欢 茶。        words are separated by spaces, punctuation sticks to the word
 *   打{to play}        meaning in this sentence, when the default one does not fit
 *   还[huán]           reading, for characters with more than one, or for a rare word that is
 *                      in no list: 雾[wù]{fog}
 *   看+到{to see}      one written word made of several vocabulary words
 *
 * Every word is looked up in the vocabulary, then in the lexicon (names, default meanings,
 * everyday words the HSK lists leave out).
 *
 * Markup of the translation, linking English to the Chinese words it stands for:
 *   The [cat|猫] is [very|很] [small|小].
 *   She [came to see|来 看] me.
 */
import type { MixPart, StoryToken, StoryVocab } from '#lib/stories.js';

export type LexiconEntry = {
	pinyin?: string;
	en?: string;
	/** Vocabulary that decides whether the learner knows this word */
	parts?: string[];
};
export type Lexicon = Record<string, LexiconEntry>;
export type VocabIndex = Map<string, StoryVocab[]>;

export const PUNCTUATION = '，。！？、：；“”‘’（）《》…·';
const OPENING = '“‘（《';
const WORD = new RegExp(
	`((?:[^\\s${PUNCTUATION}+{}\\[\\]]+(?:\\[[^\\]]+\\])?\\+?)+)(?:\\{([^}]*)\\})?`,
	'y'
);

export class StoryMarkupError extends Error {}

/** A word as it is written in the markup, before it is looked up */
export type WordMarkup = {
	/** With readings and joints: 看+到, 还[huán] */
	raw: string;
	/** Meaning in this sentence */
	gloss?: string;
	before: string;
	after: string;
};

/** The characters of a word without readings and joints */
export function wordText(raw: string): string {
	return raw
		.split('+')
		.map((part) => part.replace(/\[.*?\]/, ''))
		.join('');
}

export function buildVocabIndex(rows: StoryVocab[]): VocabIndex {
	const index: VocabIndex = new Map();
	for (const row of [...rows].sort((a, b) => a.hskLevel - b.hskLevel || a.id - b.id)) {
		index.set(row.hanzi, [...(index.get(row.hanzi) ?? []), row]);
	}
	return index;
}

/**
 * "Xī ān" becomes "Xī'ān": syllables of one word are written together.
 * A capital starts a new word: "Lǐ Yuè" is a surname and a given name.
 */
export function joinPinyin(pinyin: string): string {
	return pinyin
		.trim()
		.split(/\s+/)
		.reduce((word, syllable) => {
			if (/^\p{Lu}/u.test(syllable)) return `${word} ${syllable}`;
			const needsApostrophe = word && /^[aoe]/i.test(syllable.normalize('NFD'));
			return word + (needsApostrophe ? "'" : '') + syllable;
		}, '')
		.trim();
}

/** The first dictionary meaning, short enough to stand under a word. */
export function shortMeaning(english: string): string {
	return english
		.split(/[,;]/)[0]
		.replace(/^to (?=\w)/, '')
		.trim();
}

function findVocab(hanzi: string, reading: string | undefined, vocab: VocabIndex) {
	const rows = vocab.get(hanzi);
	if (!rows || !reading) return rows?.[0];
	return rows.find((row) => joinPinyin(row.pinyin) === joinPinyin(reading));
}

type ResolvedPart = { pinyin: string; gloss: string; vocab: StoryVocab[]; isVocab: boolean };

function resolvePart(raw: string, vocab: VocabIndex, lexicon: Lexicon): ResolvedPart {
	const [, hanzi, reading] = raw.match(/^([^[]+)(?:\[([^\]]+)\])?$/) ?? [];
	if (!hanzi) throw new StoryMarkupError(`Malformed word "${raw}"`);

	const entry = lexicon[raw] ?? lexicon[hanzi] ?? (reading ? { pinyin: reading } : undefined);
	const word = findVocab(hanzi, reading ?? entry?.pinyin, vocab);
	if (word) {
		return {
			pinyin: word.pinyin,
			gloss: entry?.en ?? shortMeaning(word.english),
			vocab: [word],
			isVocab: true
		};
	}

	if (!entry)
		throw new StoryMarkupError(`"${raw}" is in no word list, so it needs a pinyin and a meaning`);
	const parts = (entry.parts ?? []).map((part) => resolvePart(part, vocab, lexicon));
	const pinyin = reading ?? entry.pinyin ?? parts.map((p) => p.pinyin).join(' ');
	if (!pinyin) throw new StoryMarkupError(`"${raw}" has no pinyin in the lexicon`);
	const isName = /^\p{Lu}/u.test(pinyin);
	return {
		pinyin,
		gloss: isName ? '' : (entry.en ?? parts.map((p) => p.gloss).join(' ')),
		vocab: parts.flatMap((p) => p.vocab),
		isVocab: parts.length > 0 && parts.every((p) => p.isVocab) && entry.parts!.join('') === hanzi
	};
}

/** Meaning of a compound without its own entry: 看+了+看 is "look", not "look [done] look". */
function joinGlosses(parts: ResolvedPart[]): string {
	const glosses = parts.map((p) => p.gloss.split(/[;,]/)[0].trim()).filter(Boolean);
	const content = glosses.filter((gloss) => !gloss.startsWith('['));
	return [...new Set(content.length > 0 ? content : glosses)].join(' ');
}

export function resolveWord(
	{ raw: markup, gloss, before, after }: WordMarkup,
	vocab: VocabIndex,
	lexicon: Lexicon
): StoryToken & { vocab: StoryVocab[] } {
	const raws = markup.split('+');
	const text = wordText(markup);
	const parts = raws.map((raw) => resolvePart(raw, vocab, lexicon));
	const words = parts.flatMap((p) => p.vocab);
	return {
		text,
		pinyin: joinPinyin(parts.map((p) => p.pinyin).join(' ')),
		gloss: gloss ?? (raws.length > 1 ? (lexicon[text]?.en ?? joinGlosses(parts)) : parts[0].gloss),
		before,
		after,
		vocabIds: [...new Set(words.map((w) => w.id))],
		isVocab: parts.every((p) => p.isVocab),
		vocab: words
	};
}

export type ResolvedToken = ReturnType<typeof resolveWord>;

/** The words of a sentence. `rest` is an opening mark at the end, which has no word to stand at. */
export function splitWords(markup: string): { words: WordMarkup[]; rest: string } {
	const words: WordMarkup[] = [];
	let opening = '';
	let i = 0;
	while (i < markup.length) {
		const char = markup[i];
		if (/\s/.test(char)) {
			i++;
		} else if (OPENING.includes(char)) {
			opening += char;
			i++;
		} else if (PUNCTUATION.includes(char)) {
			const last = words.at(-1);
			if (last && !opening) last.after += char;
			else opening += char;
			i++;
		} else {
			WORD.lastIndex = i;
			const match = WORD.exec(markup);
			if (!match || match[1].endsWith('+')) {
				throw new StoryMarkupError(`Unexpected "${markup.slice(i, i + 10)}"`);
			}
			words.push({ raw: match[1], gloss: match[2], before: opening, after: '' });
			opening = '';
			i = WORD.lastIndex;
		}
	}
	return { words, rest: opening };
}

export function parseSentence(markup: string, vocab: VocabIndex, lexicon: Lexicon) {
	const { words, rest } = splitWords(markup);
	const tokens = words.map((word) => resolveWord(word, vocab, lexicon));
	if (rest) throw new StoryMarkupError(`Dangling punctuation "${rest}"`);
	return tokens;
}

/**
 * Splits a translation into plain text and pieces linked to tokens of the Chinese sentence.
 * `lenient` drops links that fit nowhere, for a sentence that is still being written.
 */
export function parseTranslation(
	markup: string,
	tokens: Pick<StoryToken, 'text'>[],
	lenient = false
): { english: string; mix: MixPart[] } {
	const used = new Set<number>();
	const isFree = (index: number, word: string) => tokens[index]?.text === word && !used.has(index);
	const findTokens = (words: string[]) => {
		// Words that stand together first: in 下 个 月 有 一 个 比赛, 一 个 is not the first 个
		const start = tokens.findIndex((_, i) => words.every((word, n) => isFree(i + n, word)));
		return words.flatMap((word, n) => {
			const index = start >= 0 ? start + n : tokens.findIndex((_, i) => isFree(i, word));
			if (index === -1) {
				if (lenient) return [];
				throw new StoryMarkupError(`No (further) "${word}" to link to`);
			}
			used.add(index);
			return index;
		});
	};

	const mix: MixPart[] = [];
	// Odd pieces are the ones in brackets
	markup.split(/\[([^\]]*)\]/).forEach((piece, i) => {
		if (i % 2 === 0) {
			if (/[[\]|]/.test(piece)) throw new StoryMarkupError(`Stray bracket in "${piece}"`);
			if (piece) mix.push({ text: piece, tokens: [] });
			return;
		}
		const [text, words, ...rest] = piece.split('|');
		if (!text.trim() || text !== text.trim() || !words?.trim() || rest.length > 0) {
			throw new StoryMarkupError(`Malformed link "[${piece}]"`);
		}
		mix.push({ text, tokens: findTokens(words.trim().split(/\s+/)) });
	});
	return { english: mix.map((part) => part.text).join(''), mix };
}

/** The opposite of `splitWords` */
export function joinWords(words: WordMarkup[]): string {
	return words
		.map(({ raw, gloss, before, after }, i) => {
			const space = i > 0 && !words[i - 1].after ? ' ' : '';
			return space + before + raw + (gloss === undefined ? '' : `{${gloss}}`) + after;
		})
		.join('');
}

/** The opposite of `parseTranslation` */
export function joinTranslation(mix: MixPart[], tokens: Pick<StoryToken, 'text'>[]): string {
	return mix
		.map(({ text, tokens: own }) =>
			own.length > 0 ? `[${text}|${own.map((i) => tokens[i].text).join(' ')}]` : text
		)
		.join('');
}
