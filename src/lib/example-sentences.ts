/**
 * The example sentences of a word, which are the hint on a flashcard.
 * They are stored as one text with a line per sentence: `<pinyin> - <English>`.
 */
import { stripTones } from '#lib/pinyin.js';

export const SENTENCE_SEPARATOR = ' - ';

const BLANK = '[...]';

type Word = { hanzi: string; pinyin: string };

/** Characters that AI-written pinyin and the word list use for the same letter */
const SAME_LETTER: Record<string, string> = { ɡ: 'g', ɑ: 'a', v: 'u' };

/** Lowercase without tones. Keeps the length, so that positions also fit the original text. */
function fold(text: string): string {
	return text
		.split('')
		.map((char) => {
			const plain = stripTones(char).toLowerCase();
			return SAME_LETTER[plain] ?? (plain.length === 1 ? plain : char);
		})
		.join('');
}

function escapeRegExp(text: string): string {
	return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** The syllables in a row, no matter if they are written as one word or apart. */
function syllablePattern(syllables: string[]): string {
	return syllables
		.map((syllable, i) => (i > 0 && syllable === 'r' ? 'e?r' : escapeRegExp(syllable)))
		.join("[\\s'’-]*");
}

function maskPinyin(text: string, word: Word): string {
	const pinyin = word.pinyin.normalize('NFC').trim();
	if (!pinyin) return text;

	// The same tones: also inside of a longer word, like dà in dàjiā
	const exact = new RegExp(syllablePattern(pinyin.split(/\s+/)), 'giu');
	const masked = text.normalize('NFC').replaceAll(word.hanzi, BLANK).replace(exact, BLANK);

	// Other tones, because they change in a sentence: yī bān is spoken and often written yì bān.
	// A single syllable has to stand alone here, otherwise jiè would also be found in jiéshù.
	const syllables = fold(pinyin).split(/\s+/);
	const pattern = syllablePattern(syllables);
	const anyTone = new RegExp(
		syllables.length > 1 ? pattern : `(?<!\\p{L})${pattern}(?!\\p{L})`,
		'gu'
	);

	let result = '';
	let end = 0;
	for (const match of fold(masked).matchAll(anyTone)) {
		result += masked.slice(end, match.index) + BLANK;
		end = match.index + match[0].length;
	}
	return result + masked.slice(end);
}

/** Hide the word in the pinyin of its example sentences, so that the hint does not give it away. */
export function maskSentences(sentences: string, word: Word): string {
	return sentences
		.split('\n')
		.map((line) => {
			const [pinyin, ...english] = line.split(SENTENCE_SEPARATOR);
			return [maskPinyin(pinyin, word), ...english].join(SENTENCE_SEPARATOR);
		})
		.join('\n');
}

/** Whether the pinyin of a sentence uses the word, so that there is something to hide. */
export function usesWord(pinyin: string, word: Word): boolean {
	return maskPinyin(pinyin, word).includes(BLANK);
}
