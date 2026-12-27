<script lang="ts">
	import {
		attachMarks,
		capitalize,
		masteryOf,
		unreadWords,
		weakestMastery,
		wordKey,
		type Mastery,
		type StorySentence,
		type WordStates
	} from '#lib/stories.js';
	import { MASTERY_STYLE } from '#lib/mastery.js';
	import { pop } from '#lib/transitions.js';

	interface Props {
		sentence: StorySentence;
		states: WordStates;
		/** Position of the token whose card is open */
		highlight?: number;
		onword: (index: number, anchor: HTMLElement) => void;
	}

	let { sentence, states, highlight, onword }: Props = $props();

	/** The only word that still keeps this sentence from turning into Chinese */
	let lastWord = $derived.by(() => {
		const unread = unreadWords(sentence, states);
		return unread.length === 1 ? wordKey(unread[0]) : null;
	});

	/** The end of the text before a new sentence or quote */
	const SENTENCE_START = /(?:^|[.!?…]["'”]*\s+)["'“(]*$|(?:^|\s)["“]$/;

	const LOOK: Record<Mastery, string> = {
		new: 'underline decoration-base-content/50 decoration-dotted underline-offset-4',
		pinyin: 'inline-block font-medium',
		hanzi: 'hanzi inline-block text-2xl leading-none'
	};

	type Word = { text: string; index: number; mastery: Mastery };

	let parts = $derived.by(() => {
		let before = '';
		return attachMarks(sentence.mix).map(({ text, tokens, prefix, suffix }) => {
			const isStart = SENTENCE_START.test(before + prefix) && /^\p{Lu}/u.test(text);
			before += prefix + text + suffix;
			return { text, prefix, suffix, words: wordsFor(text, tokens, isStart) };
		});
	});

	/** What to show for a linked piece: its English, or its Chinese words */
	function wordsFor(text: string, tokens: number[], isStart: boolean): Word[] {
		if (tokens.length === 0) return [];
		const words = tokens.map((i) => sentence.tokens[i]);
		// English stands for all its Chinese words together, so it stays until all are known
		if (weakestMastery(words, states) === 'new') {
			const firstNew = words.findIndex((word) => masteryOf(word, states) === 'new');
			return [{ text, index: tokens[firstNew], mastery: 'new' }];
		}
		return words.map((word, n) => {
			const mastery = masteryOf(word, states);
			const pinyin = isStart && n === 0 ? capitalize(word.pinyin) : word.pinyin;
			return { text: mastery === 'hanzi' ? word.text : pinyin, index: tokens[n], mastery };
		});
	}

	function background(index: number): string {
		if (highlight === index) return 'bg-warning/40';
		return wordKey(sentence.tokens[index]) === lastWord ? 'bg-amber-300/50' : '';
	}
</script>

<!-- No line breaks between the pieces: whitespace would show up as gaps. -->
<p class="text-lg leading-loose">
	{#each parts as { text, words, prefix, suffix }, p (p)}{#each words as word, w (word.index)}<span
				class="whitespace-nowrap {w > 0 ? 'ml-1' : ''}"
				>{w === 0 ? prefix : ''}<button
					type="button"
					class="cursor-pointer rounded px-0.5 text-left whitespace-normal transition-colors hover:bg-base-300 {MASTERY_STYLE[
						word.mastery
					].text} {background(word.index)}"
					onclick={(e) => onword(word.index, e.currentTarget)}
					>{#key word.mastery}<span
							lang={word.mastery === 'new' ? 'en' : 'zh-CN'}
							class={LOOK[word.mastery]}
							in:pop>{word.text}</span
						>{/key}</button
				>{w === words.length - 1 ? suffix : ''}</span
			>{:else}{text}{/each}{/each}
</p>
