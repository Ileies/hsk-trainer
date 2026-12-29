/**
 * Prompt and check for the AI that prepares a sentence in the story writer: it finds the words, their
 * meaning in this sentence, and the links to the translation. Pure module.
 */
import { MAX_GLOSS_LENGTH } from '#lib/stories/check.js';
import { knownWords, markWords, plainChinese, plainEnglish } from '#lib/stories/edit.js';
import type { StoryLine } from '#lib/stories/format.js';
import {
	parseSentence,
	parseTranslation,
	resolveWord,
	splitWords,
	StoryMarkupError,
	type Lexicon,
	type VocabIndex
} from '#lib/stories/markup.js';

export type AnnotateInput = {
	/** Plain Chinese */
	zh: string;
	/** Plain translation, empty when the AI should write it */
	en: string;
	hskLevel: number;
	/** The sentences before this one, for the context */
	context: string[];
	vocab: VocabIndex;
	/** Including the words of the story */
	lexicon: Lexicon;
};

export type Annotation = StoryLine & { words: Lexicon };

/** The format of the reply, for the structured output of OpenAI */
export const ANNOTATION_SCHEMA = {
	type: 'object',
	additionalProperties: false,
	required: ['zh', 'en', 'words'],
	properties: {
		zh: { type: 'string' },
		en: { type: 'string' },
		words: {
			type: 'array',
			items: {
				type: 'object',
				additionalProperties: false,
				required: ['word', 'pinyin', 'meaning'],
				properties: {
					word: { type: 'string' },
					pinyin: { type: 'string' },
					meaning: { type: 'string' }
				}
			}
		}
	}
};

/** The words our own dictionary finds, so that the model only has to correct them */
function describeWords({ zh, vocab, lexicon }: AnnotateInput): string {
	return splitWords(markWords(zh, knownWords(vocab, lexicon)))
		.words.map((word) => {
			try {
				const { text, pinyin, gloss } = resolveWord(word, vocab, lexicon);
				return `${text} = ${pinyin}, ${gloss || 'a name'}`;
			} catch {
				return `${word.raw} = NOT IN THE DICTIONARY`;
			}
		})
		.join('\n');
}

export function buildAnnotatePrompt(input: AnnotateInput): string {
	const { zh, en, hskLevel, context } = input;
	return `You prepare one sentence of a graded Chinese story (HSK ${hskLevel}) for learners. The reader sees the English translation, in which every known word is replaced by its Chinese counterpart.
${context.length > 0 ? `\nThe story so far:\n${context.join('\n')}\n` : ''}
Sentence: ${zh}
Translation: ${en || '(none yet, write a natural one in the past tense)'}

Words our dictionary finds, with the default meaning:
${describeWords(input)}

Reply with three fields.

"zh" is the sentence with a space between words. Punctuation sticks to the word before it.
- Do not change, add or remove any character.
- Correct the words above where they are split wrongly.
- Add {meaning} directly after a word only when its default meaning does not fit here: 打{to play} 篮球. At most ${MAX_GLOSS_LENGTH} characters.
- Join the parts of a word that is not in the dictionary, but whose parts are, with +: 看+到{to see}.
- A character with another reading than the default gets it in brackets: 还[huán]{to return}.

"en" is the translation with links to the Chinese words: The [cat's|猫 的] [name|名字] [was|叫] [Rice|米饭].
- ${en ? 'Do not change the text of the translation, only add the links.' : 'Write it without Chinese and without dashes.'}
- Link nearly every Chinese word that has a counterpart, as small as possible: one English word or phrase to one Chinese word. Swapping them must make sense.
- Several Chinese words share a link only when English cannot be split: [my|我 的], [can't|不 能], [a|一 只].
- Link whole English words: [I'm|我], [to look at|看], [came home|回家].
- Leave out articles, helping verbs and grammar words like 了 when nothing stands for them.
- Write the Chinese word as in the sentence, without {}, [] or +. Each word can be linked once.

"words" has every word that is in no dictionary, once: names and rare words, with pinyin with tone marks and a short English meaning. A name starts with a capital letter: 小美, Xiǎoměi. Leave it empty when there are none.`;
}

/** The prompt for another try, after a reply that `readAnnotation` did not accept */
export function buildRetryPrompt(input: AnnotateInput, reply: string, problem: string): string {
	return `${buildAnnotatePrompt(input)}

Your last reply was wrong:
${reply}
Problem: ${problem}
Reply again and correct it.`;
}

/** Throws a `StoryMarkupError` that says what is wrong when the story could not use the reply. */
export function readAnnotation(reply: string, input: AnnotateInput): Annotation {
	let parsed;
	try {
		parsed = JSON.parse(reply);
	} catch {
		throw new StoryMarkupError('The reply is not JSON');
	}
	const { zh, en, words } = parsed ?? {};
	if (typeof zh !== 'string' || typeof en !== 'string' || !Array.isArray(words)) {
		throw new StoryMarkupError('A field is missing');
	}

	const { vocab, lexicon } = input;
	const isKnown = knownWords(vocab, lexicon);
	const added: Lexicon = {};
	for (const { word, pinyin, meaning } of words) {
		// The dictionary knows better, and a word of the story is not to be changed from here
		if (![word, pinyin, meaning].every((v) => typeof v === 'string') || isKnown(word)) continue;
		if (word && pinyin && zh.includes(word)) added[word] = { pinyin, en: meaning };
	}

	const all = { ...lexicon, ...added };
	const tokens = parseSentence(zh, vocab, all);
	if (plainChinese(zh) !== input.zh) throw new StoryMarkupError('The Chinese text was changed');
	const nameless = tokens.find(({ gloss, pinyin }) => !gloss && !/^\p{Lu}/u.test(pinyin));
	if (nameless) throw new StoryMarkupError(`"${nameless.text}" has no meaning`);

	const { mix } = parseTranslation(en, tokens);
	if (!mix.some((part) => part.tokens.length > 0)) throw new StoryMarkupError('There are no links');
	if (input.en && plainEnglish(en) !== input.en) {
		throw new StoryMarkupError('The text of the translation was changed');
	}
	return { zh, en, words: added };
}
