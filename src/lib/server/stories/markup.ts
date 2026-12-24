/**
 * Turns the story markup into tokens. Pure module: used by the app and by scripts/check-stories.ts.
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
 */
import type { StoryToken, StoryVocab } from '#lib/stories.js';

export type LexiconEntry = {
	pinyin?: string;
	en?: string;
	/** Vocabulary that decides whether the learner knows this word */
	parts?: string[];
};
export type Lexicon = Record<string, LexiconEntry>;
export type VocabIndex = Map<string, StoryVocab[]>;

const PUNCTUATION = '，。！？、：；“”‘’（）《》…·';
const OPENING = '“‘（《';
const WORD = new RegExp(
	`((?:[^\\s${PUNCTUATION}+{}\\[\\]]+(?:\\[[^\\]]+\\])?\\+?)+)(?:\\{([^}]*)\\})?`,
	'y'
);

export class StoryMarkupError extends Error {}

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

type ResolvedPart = { pinyin: string; gloss: string; vocab: StoryVocab[]; markable: boolean };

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
			markable: true
		};
	}

	if (!entry)
		throw new StoryMarkupError(`"${raw}" is neither in the vocabulary nor in the lexicon`);
	const parts = (entry.parts ?? []).map((part) => resolvePart(part, vocab, lexicon));
	const pinyin = reading ?? entry.pinyin ?? parts.map((p) => p.pinyin).join(' ');
	if (!pinyin) throw new StoryMarkupError(`"${raw}" has no pinyin in the lexicon`);
	const isName = /^\p{Lu}/u.test(pinyin);
	return {
		pinyin,
		gloss: isName ? '' : (entry.en ?? parts.map((p) => p.gloss).join(' ')),
		vocab: parts.flatMap((p) => p.vocab),
		markable: parts.length > 0 && parts.every((p) => p.markable) && entry.parts!.join('') === hanzi
	};
}

/** Meaning of a compound without its own entry: 看+了+看 is "look", not "look [done] look". */
function joinGlosses(parts: ResolvedPart[]): string {
	const glosses = parts.map((p) => p.gloss.split(/[;,]/)[0].trim()).filter(Boolean);
	const content = glosses.filter((gloss) => !gloss.startsWith('['));
	return [...new Set(content.length > 0 ? content : glosses)].join(' ');
}

function resolveWord(
	markup: string,
	gloss: string | undefined,
	vocab: VocabIndex,
	lexicon: Lexicon
): StoryToken & { vocab: StoryVocab[] } {
	const raws = markup.split('+');
	const text = raws.map((raw) => raw.replace(/\[.*?\]/, '')).join('');
	const parts = raws.map((raw) => resolvePart(raw, vocab, lexicon));
	const words = parts.flatMap((p) => p.vocab);
	return {
		text,
		pinyin: joinPinyin(parts.map((p) => p.pinyin).join(' ')),
		gloss: gloss ?? (raws.length > 1 ? (lexicon[text]?.en ?? joinGlosses(parts)) : parts[0].gloss),
		before: '',
		after: '',
		vocabIds: [...new Set(words.map((w) => w.id))],
		markable: parts.every((p) => p.markable),
		vocab: words
	};
}

export type ResolvedToken = ReturnType<typeof resolveWord>;

export function parseSentence(markup: string, vocab: VocabIndex, lexicon: Lexicon) {
	const tokens: ResolvedToken[] = [];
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
			const last = tokens.at(-1);
			if (last && !opening) last.after += char;
			else opening += char;
			i++;
		} else {
			WORD.lastIndex = i;
			const match = WORD.exec(markup);
			if (!match || match[1].endsWith('+')) {
				throw new StoryMarkupError(`Unexpected "${markup.slice(i, i + 10)}"`);
			}
			const token = resolveWord(match[1], match[2], vocab, lexicon);
			token.before = opening;
			opening = '';
			tokens.push(token);
			i = WORD.lastIndex;
		}
	}
	if (opening) throw new StoryMarkupError(`Dangling punctuation "${opening}"`);
	return tokens;
}
