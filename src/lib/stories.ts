/** Story types shared by the server (which resolves the content) and the reader UI. */

/** A vocabulary word as the reader needs it. */
export type StoryVocab = {
	id: number;
	hanzi: string;
	pinyin: string;
	english: string;
	hskLevel: number;
};

/** One word of a sentence, with the punctuation that sticks to it. */
export type StoryToken = {
	text: string;
	/** Spelled as one word: "jīhuì", not "jī huì" */
	pinyin: string;
	/** Meaning in this sentence. Empty for names, which need no translation. */
	gloss: string;
	before: string;
	after: string;
	/** Vocabulary ids this word is made of. Empty when the HSK lists do not contain it. */
	vocabIds: number[];
	/** False when the word is only related to its vocabulary (饭 is not 米饭) and cannot be marked. */
	markable: boolean;
};

export type StorySentence = { tokens: StoryToken[]; english: string };

export type StoryQuestion = { question: string; options: string[]; answer: number };

export type WordState = { learned: boolean; hanziLearned: boolean };

export const MASTERY = ['new', 'pinyin', 'hanzi'] as const;
export type Mastery = (typeof MASTERY)[number];

/** How well the learner knows a word: a compound is only as strong as its weakest part. */
export function masteryOf(vocabIds: number[], states: Record<number, WordState>): Mastery {
	if (vocabIds.length === 0) return 'new';
	if (vocabIds.every((id) => states[id]?.hanziLearned)) return 'hanzi';
	if (vocabIds.every((id) => states[id]?.learned)) return 'pinyin';
	return 'new';
}

const LATIN_PUNCTUATION: Record<string, string> = {
	'，': ',',
	'。': '.',
	'！': '!',
	'？': '?',
	'、': ',',
	'：': ':',
	'；': ';',
	'（': '(',
	'）': ')',
	'《': '“',
	'》': '”',
	'……': '...'
};

/** Chinese full-width punctuation looks broken next to pinyin. */
export function latinPunctuation(text: string): string {
	return text.replace(/……|[，。！？、：；（）《》]/g, (c) => LATIN_PUNCTUATION[c]);
}

export function capitalize(text: string): string {
	return text.charAt(0).toUpperCase() + text.slice(1);
}

export function chineseText(tokens: StoryToken[]): string {
	return tokens.map((t) => t.before + t.text + t.after).join('');
}

/** True when a pinyin sentence starts at this token, so its first letter is capitalized. */
export function startsSentence(tokens: StoryToken[], index: number): boolean {
	if (index === 0) return true;
	const previous = tokens[index - 1].after;
	const opensQuote = /[“《]/.test(tokens[index].before);
	// “Nǐ hǎo!” tā shuō: the sentence goes on after the quote
	if (/[！？]”$/.test(previous)) return opensQuote;
	return /[。！？]/.test(previous) || (opensQuote && /[：，]$/.test(previous));
}

/** The sentence in pinyin, with western punctuation: "Tā shuō: “Nǐ hǎo!”" */
export function pinyinText(tokens: StoryToken[]): string {
	return tokens
		.map((t, i) => {
			const word = startsSentence(tokens, i) ? capitalize(t.pinyin) : t.pinyin;
			return latinPunctuation(t.before) + word + latinPunctuation(t.after);
		})
		.join(' ');
}

/** A title in all three forms */
export type StoryTitle = { hanzi: string; pinyin: string; english: string };

export function titleOf(sentence: StorySentence): StoryTitle {
	return {
		hanzi: chineseText(sentence.tokens),
		pinyin: pinyinText(sentence.tokens),
		english: sentence.english
	};
}
