/**
 * The prompt behind the "Explain" button on a flashcard.
 * Pure module: the route collects the words, this file only turns them into text.
 */

/**
 * Explanations saved before this moment were written with an older prompt. They are generated again
 * when somebody asks for them. Move it forward whenever the prompt changes in a way that matters.
 */
export const PROMPT_CHANGED_AT = new Date('2026-12-25T18:06:00Z');

export interface PromptWord {
	hanzi: string;
	pinyin: string;
	english: string;
}

export interface ExplainPromptInput {
	word: PromptWord & { hskLevel: number };
	/** What the learner typed, empty when they asked for the solution without answering */
	typed: string;
	/** Other vocabulary words that are spelled like the typed text */
	typedWords: PromptWord[];
	/** Other vocabulary words that share a character with the word */
	relatedWords: PromptWord[];
}

const INSTRUCTIONS = `You write the explanation on a flashcard in an app for learning spoken Mandarin. The learner sees an English meaning and types the pinyin without tone marks. They have now seen the solution and pressed "Explain", because they want something that makes the word stick.

The card already shows the characters, the pinyin, the meaning and what the learner typed. Do not repeat that as if it were news. Tell them something the card does not show.

How to explain the mistake:
- They typed a part of the word: say what that part means on its own and what the missing part adds, so that the whole word makes sense.
- They typed a different real word: say what it means and how it differs. If the meanings are close, say when to use which.
- They mixed up a sound or its spelling (x/sh, q/ch, zh/z, -n/-ng, ...): name the exact difference and how to keep the two apart.
- They typed nothing, or you cannot tell what they meant: do not guess, just teach the word.

How to teach the word:
- Several syllables: give the literal meaning of the parts, like "fēi (to fly) + jī (machine)", and one or two common words that share a part.
- One syllable: give a common compound or the typical phrase it is used in.
- HSK 5 and 6: also say if it is formal, casual or mostly written, and how it differs from the simpler word for the same thing.

Rules:
- At most 60 words before the example sentences. The first sentence carries the most useful point.
- Be accurate. If a part has no clear meaning in this word (loanwords, names, old compounds), say so or leave it out. Never invent an origin.
- Do not count syllables, describe how the tones sound, or tell the learner to remember or repeat something.
- Typing without tone marks is how the app works. Never treat missing tones as a mistake.
- No praise, no encouragement, no introduction.
- Write in plain English. Write Chinese words in pinyin with tone marks, not in characters, and do not describe how characters look.
- No headings and no bold text.
- The word lists in the input are hints. Use what fits and ignore the rest. A typed syllable that is part of the word nearly always stands for that part, not for another word that sounds the same.

Then leave an empty line and add two short everyday example sentences as a Markdown list, each as "- pinyin with tone marks - English translation". Both use the word. Only if the learner typed a different word with a similar meaning, use one sentence for each of the two words.

Example for the word 飞机 (fēi jī), "airplane", when the learner typed "ji":

Jī on its own means machine, so you had the second half. An airplane is a flying machine: fēi (to fly) + jī (machine). The same jī is in shǒujī (hand machine: mobile phone) and sījī (driver, the one in charge of the machine).

- Wǒ zuò fēijī qù Běijīng. - I am flying to Beijing.
- Fēijī jǐ diǎn qǐfēi? - What time does the plane take off?

Never write something like this, it only repeats the card: "You typed ji, which is only the second syllable. Remember the two-beat sound fēi jī and you will have the whole word!"`;

const describe = (word: PromptWord) => `${word.hanzi} (${word.pinyin}): ${word.english}`;

function wordList(title: string, words: PromptWord[]): string[] {
	return words.length > 0 ? ['', title, ...words.map((w) => `- ${describe(w)}`)] : [];
}

export function buildExplainPrompt({ word, typed, typedWords, relatedWords }: ExplainPromptInput): {
	instructions: string;
	input: string;
} {
	const input = [
		`Word: ${describe(word)}`,
		`Level: HSK ${word.hskLevel}`,
		typed
			? `The learner typed: ${JSON.stringify(typed)}`
			: 'The learner typed nothing and asked for the solution.',
		...wordList('Vocabulary spelled like the typed text:', typedWords),
		...wordList('Vocabulary that shares a character with the word:', relatedWords)
	].join('\n');

	return { instructions: INSTRUCTIONS, input };
}
