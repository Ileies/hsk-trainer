/**
 * Prompt and parser for the example sentences of a word.
 * Pure module: used by the "Fix hint" button and by `scripts/generate-sentences.ts`.
 */
import { SENTENCE_SEPARATOR, usesWord } from '#lib/example-sentences.js';

export interface SentenceWord {
	hanzi: string;
	pinyin: string;
	english: string;
	hskLevel: number;
}

const SENTENCE_COUNT = 3;

/** `rejected` are the current sentences of the word when somebody asked for better ones. */
export function buildSentencePrompt(word: SentenceWord, rejected?: string | null): string {
	const level =
		word.hskLevel <= 2
			? 'very simple, beginner'
			: word.hskLevel <= 4
				? 'everyday, intermediate'
				: 'natural, advanced';

	const prompt = `HSK ${word.hskLevel} Chinese word: ${word.hanzi} (${word.pinyin}), meaning: ${word.english}

Reply with exactly ${SENTENCE_COUNT} lines, nothing else. Each line is an example sentence in this exact format:
<pinyin> - <English>

IMPORTANT: the pinyin MUST use Latin letters with tone diacritics (like Wǒ, nǐ, hǎo). Do NOT write Chinese characters. Do NOT write hanzi.
Every sentence MUST contain the word itself, complete and spelled ${word.pinyin}. Do not replace it with a synonym or a related word.
Use the dictionary tones of every word, without tone changes: yī bān, not yì bān.
Sentences should be ${level} level, use ${word.hanzi} naturally, and stay under 10 English words.

Example output for 爱 (ài):
Wǒ ài wǒ de jiārén. - I love my family.
Tā ài chī miàntiáo. - She loves eating noodles.
Nǐ ài shénme yùndòng? - What sport do you love?`;

	return rejected
		? `${prompt}

The learner reported these sentences as bad. They may use another word, wrong pinyin or an unnatural phrase. Write new ones:
${rejected}`
		: prompt;
}

/** The sentences as they are stored, or null when the reply breaks a rule of the prompt. */
export function parseSentences(reply: string, word: SentenceWord): string | null {
	const lines = reply
		.split('\n')
		.map((line) => line.trim())
		.filter(Boolean);
	if (lines.length !== SENTENCE_COUNT) return null;

	const valid = lines.every((line) => {
		const separator = line.indexOf(SENTENCE_SEPARATOR);
		if (separator === -1) return false;
		const pinyin = line.slice(0, separator);
		const english = line.slice(separator + SENTENCE_SEPARATOR.length).trim();
		return (
			english !== '' &&
			!/\p{Script=Han}/u.test(line) &&
			/[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/iu.test(pinyin.normalize('NFC')) &&
			usesWord(pinyin, word)
		);
	});
	return valid ? lines.join('\n') : null;
}
