<script lang="ts">
	import {
		linkedWords,
		masteryOf,
		stateKeys,
		unreadWords,
		wordKey,
		type StorySentence,
		type StoryTitle,
		type StoryToken,
		type WordStates
	} from '#lib/stories.js';
	import { MASTERY_STYLE } from '#lib/mastery.js';
	import { turnOver } from '#lib/transitions.js';
	import MixedSentence from '../MixedSentence.svelte';
	import Sentence from '../Sentence.svelte';
	import StoryProgress from '../StoryProgress.svelte';
	import AppWindow from './AppWindow.svelte';

	interface Props {
		title: StoryTitle;
		hskLevel: number;
		sentences: StorySentence[];
	}

	let { title, hskLevel, sentences }: Props = $props();

	/** Characters follow the pinyin of a word after this many other words */
	const LAG = 7;

	// In the order of the text, so that the Chinese spreads from the top
	let words = $derived([
		...new Map(sentences.flatMap(linkedWords).map((word) => [wordKey(word), word])).values()
	]);
	let steps = $derived(words.length + LAG);

	let step = $state(12);
	/** Words the visitor has moved by hand, until the slider moves again */
	let byHand = $state.raw<WordStates>({});

	const stateOf = (token: StoryToken, learned: boolean, hanziLearned: boolean): WordStates =>
		Object.fromEntries(stateKeys(token).map((key) => [key, { learned, hanziLearned }]));

	let states = $derived.by(() => {
		const known: WordStates = {};
		words.forEach((word, i) => Object.assign(known, stateOf(word, i < step, i < step - LAG)));
		Object.assign(known, byHand);
		// Small grammar words have no English counterpart. They come along with their sentence.
		for (const sentence of sentences) {
			if (unreadWords(sentence, known).length > 0) continue;
			for (const token of sentence.tokens) Object.assign(known, stateOf(token, true, true));
		}
		return known;
	});

	let counts = $derived.by(() => {
		const result = { new: 0, pinyin: 0, hanzi: 0 };
		for (const word of words) result[masteryOf(word, states)]++;
		return result;
	});
	let readable = $derived(sentences.map((s) => unreadWords(s, states).length === 0));

	function advance(token: StoryToken) {
		const next = {
			new: [true, false],
			pinyin: [true, true],
			hanzi: [false, false]
		} as const;
		const [learned, hanziLearned] = next[masteryOf(token, states)];
		byHand = { ...byHand, ...stateOf(token, learned, hanziLearned) };
	}
</script>

<div class="grid items-start gap-8 lg:grid-cols-[20rem_1fr] lg:gap-14">
	<div class="lg:sticky lg:top-8">
		<label for="known-words" class="font-bold">Words you know</label>
		<input
			id="known-words"
			type="range"
			min="0"
			max={steps}
			value={step}
			oninput={(e) => {
				step = e.currentTarget.valueAsNumber;
				byHand = {};
			}}
			class="range mt-3 w-full range-primary"
			aria-valuetext="{Math.min(step, words.length)} of {words.length} words"
		/>
		<div class="mt-1 flex justify-between text-sm text-base-content/75" aria-hidden="true">
			<span>none</span>
			<span>all</span>
		</div>

		<ol class="mt-6 space-y-1.5">
			<li class="flex items-baseline gap-3">
				<span class="w-20 underline decoration-base-content/50 decoration-dotted underline-offset-4"
					>cat</span
				>
				<span class="text-sm text-base-content/80">a word you still have to learn</span>
			</li>
			<li class="flex items-baseline gap-3">
				<span class="w-20 font-medium {MASTERY_STYLE.pinyin.text}">māo</span>
				<span class="text-sm text-base-content/80">you know how it sounds</span>
			</li>
			<li class="flex items-baseline gap-3">
				<span lang="zh-CN" class="hanzi w-20 text-2xl leading-none {MASTERY_STYLE.hanzi.text}"
					>猫</span
				>
				<span class="text-sm text-base-content/80">you can read it</span>
			</li>
		</ol>
	</div>

	<AppWindow page="/stories">
		<div class="p-4 sm:p-6">
			<h3>
				<span lang="zh-CN" class="hanzi block text-4xl leading-tight">{title.hanzi}</span>
				<span class="text-lg font-bold">{title.english}</span>
				<span class="text-lg text-base-content/75">HSK {hskLevel}</span>
			</h3>
			<div class="space-y-2 py-4">
				<StoryProgress
					{counts}
					readable={readable.filter(Boolean).length}
					sentences={sentences.length}
				/>
			</div>
			<article class="sheet px-4 py-5 sm:px-8 sm:py-6">
				{#each sentences as sentence, i (i)}
					{#if readable[i]}
						<div in:turnOver class="rounded-lg py-1">
							<Sentence
								tokens={sentence.tokens}
								{states}
								script="hanzi"
								onword={(index) => advance(sentence.tokens[index])}
							/>
						</div>
					{:else}
						<div in:turnOver>
							<MixedSentence
								{sentence}
								{states}
								onword={(index) => advance(sentence.tokens[index])}
							/>
						</div>
					{/if}
				{/each}
			</article>
		</div>
	</AppWindow>
</div>
