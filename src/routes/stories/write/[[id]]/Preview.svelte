<!-- The chapter like the reader shows it to somebody who knows no word, the pinyin, or everything. -->
<script lang="ts">
	import MixedSentence from '#lib/components/MixedSentence.svelte';
	import Sentence from '#lib/components/Sentence.svelte';
	import { MASTERY_STYLE } from '#lib/mastery.js';
	import type { StoryChapter, StoryLine } from '#lib/stories/format.js';
	import { parseSentence, parseTranslation } from '#lib/stories/markup.js';
	import {
		MASTERY,
		masteryOf,
		stateKeys,
		unreadWords,
		type Mastery,
		type StorySentence,
		type StoryToken,
		type WordStates
	} from '#lib/stories.js';
	import { getWriter } from './writer.js';

	let { chapter }: { chapter: StoryChapter } = $props();

	const writer = getWriter();

	let mastery = $state<Mastery>('pinyin');
	/** Words that were clicked */
	let byHand = $state.raw<WordStates>({});

	function resolve({ zh, en }: StoryLine): StorySentence | null {
		try {
			const tokens = parseSentence(zh, writer.vocab, writer.lexicon);
			return { tokens, ...parseTranslation(en, tokens) };
		} catch {
			return null;
		}
	}

	let paragraphs = $derived(
		chapter.paragraphs.map((paragraph) =>
			paragraph.map((line) => ({ line, sentence: resolve(line) }))
		)
	);

	const stateOf = (token: StoryToken, level: Mastery): WordStates =>
		Object.fromEntries(
			stateKeys(token).map((key) => [
				key,
				{ learned: level !== 'new', hanziLearned: level === 'hanzi' }
			])
		);

	let states = $derived.by(() => {
		const all: WordStates = {};
		for (const { sentence } of paragraphs.flat()) {
			for (const token of sentence?.tokens ?? []) Object.assign(all, stateOf(token, mastery));
		}
		return { ...all, ...byHand };
	});

	const NEXT: Record<Mastery, Mastery> = { new: 'pinyin', pinyin: 'hanzi', hanzi: 'new' };
	const advance = (token: StoryToken) =>
		(byHand = { ...byHand, ...stateOf(token, NEXT[masteryOf(token, states)]) });
</script>

<div class="space-y-4">
	<div class="flex flex-wrap items-center gap-3">
		<span class="text-sm font-bold">The reader knows</span>
		<div class="join" role="group" aria-label="The reader knows">
			{#each MASTERY as option (option)}
				<button
					type="button"
					class="btn join-item btn-sm {option === mastery ? 'btn-primary' : ''}"
					aria-pressed={option === mastery}
					onclick={() => {
						mastery = option;
						byHand = {};
					}}>{option === 'new' ? 'No word' : MASTERY_STYLE[option].label}</button
				>
			{/each}
		</div>
	</div>

	<article class="sheet space-y-6 px-4 py-5 sm:px-10 sm:py-8">
		{#each paragraphs as paragraph, p (p)}
			<div class="space-y-1.5">
				{#each paragraph as { line, sentence }, i (i)}
					{#if !sentence}
						<p class="text-error">
							{line.zh || line.en ? 'This sentence has an error' : 'Empty sentence'}
						</p>
					{:else if unreadWords(sentence, states).length === 0}
						<Sentence
							tokens={sentence.tokens}
							{states}
							script={sentence.tokens.every((token) => masteryOf(token, states) === 'hanzi')
								? 'hanzi'
								: 'both'}
							onword={(index) => advance(sentence.tokens[index])}
						/>
					{:else}
						<MixedSentence
							{sentence}
							{states}
							onword={(index) => advance(sentence.tokens[index])}
						/>
					{/if}
				{/each}
			</div>
		{/each}
	</article>
</div>
