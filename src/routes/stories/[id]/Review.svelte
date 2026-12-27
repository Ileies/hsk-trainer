<script lang="ts" module>
	import type { StorySentence, StoryVocab, WordStates } from '#lib/stories.js';

	/** "word": recall from the meaning. "hanzi": read the characters. */
	export type ReviewKind = 'word' | 'hanzi';
	export type ReviewCard = {
		word: StoryVocab;
		sentence: StorySentence;
		tokenIndex: number;
		gloss: string;
	};
</script>

<script lang="ts">
	import { tick } from 'svelte';
	import { reportApiFailure, reportClientError } from '#lib/api.js';
	import Sentence from '#lib/components/Sentence.svelte';

	interface Props {
		cards: ReviewCard[];
		kind: ReviewKind;
		states: WordStates;
		oncorrect: (vocabId: number) => void;
		onclose: () => void;
	}

	let { cards, kind, states, oncorrect, onclose }: Props = $props();

	// A missed card comes back once at the end
	// svelte-ignore state_referenced_locally
	let queue = $state.raw(cards);
	let index = $state(0);
	let answer = $state('');
	let result = $state<'correct' | 'wrong' | null>(null);
	let failure = $state('');
	let checking = $state(false);
	let correctCount = $state(0);
	let input = $state<HTMLInputElement>();
	let nextButton = $state<HTMLButtonElement>();

	let card = $derived(queue[index]);
	let isRepeat = $derived(index >= cards.length);

	async function check() {
		if (!answer.trim() || checking) return;
		checking = true;
		failure = '';
		try {
			const res = await fetch('/api/story-review', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ vocabId: card.word.id, answer, kind })
			});
			if (!res.ok) {
				failure = await reportApiFailure('story-review', res);
				return;
			}
			const { correct } = await res.json();
			result = correct ? 'correct' : 'wrong';
			if (correct) {
				correctCount++;
				oncorrect(card.word.id);
			} else if (!isRepeat) {
				queue = [...queue, card];
			}
			await tick();
			nextButton?.focus();
		} catch (err) {
			reportClientError('story-review', err);
			failure = 'The server could not be reached';
		} finally {
			checking = false;
		}
	}

	async function next() {
		index++;
		answer = '';
		result = null;
		await tick();
		input?.focus();
	}
</script>

{#if card}
	<div class="space-y-4">
		<div class="flex items-center justify-between text-sm text-base-content/75">
			<span>{index + 1} of {queue.length}{isRepeat ? ', once more' : ''}</span>
			<button type="button" class="btn btn-ghost btn-xs" onclick={onclose}>Stop</button>
		</div>

		{#if kind === 'word'}
			<div>
				<p class="text-2xl font-extrabold tracking-tight">{card.gloss}</p>
				<p class="text-sm text-base-content/75">{card.sentence.english}</p>
			</div>
			<Sentence
				tokens={card.sentence.tokens}
				{states}
				gap={result ? undefined : card.tokenIndex}
				highlight={result ? card.tokenIndex : undefined}
			/>
		{:else}
			<p class="text-sm text-base-content/75">How do you read the marked word?</p>
			<Sentence tokens={card.sentence.tokens} {states} script="hanzi" highlight={card.tokenIndex} />
		{/if}

		{#if result}
			<div
				role="status"
				class={['border-l-4 py-1 pl-4', result === 'correct' ? 'border-hanzi' : 'border-brand']}
			>
				<p class={['font-bold', result === 'correct' ? 'text-hanzi' : 'text-brand']}>
					{result === 'correct' ? 'Correct' : 'Not quite'}
				</p>
				<p class="flex flex-wrap items-baseline gap-x-3">
					<span class="hanzi text-3xl leading-tight">{card.word.hanzi}</span>
					<span class="text-xl font-medium text-pinyin">{card.word.pinyin}</span>
					<span>{card.word.english}</span>
				</p>
				{#if result === 'wrong'}
					<p class="text-sm text-base-content/80">You typed {answer}</p>
				{/if}
			</div>
			<button type="button" class="btn btn-primary" bind:this={nextButton} onclick={next}>
				{index + 1 < queue.length ? 'Next word' : 'See result'}
			</button>
		{:else}
			<form
				class="flex gap-2"
				onsubmit={(e) => {
					e.preventDefault();
					check();
				}}
			>
				<input
					bind:this={input}
					bind:value={answer}
					class="input flex-1"
					placeholder="Pinyin without tones"
					aria-label="Pinyin without tones"
					autocomplete="off"
					autocapitalize="off"
					autocorrect="off"
					spellcheck="false"
				/>
				<button class="btn btn-primary" disabled={checking || !answer.trim()}>Check</button>
			</form>
			{#if failure}<p class="text-sm text-error">Not checked: {failure}. Try again.</p>{/if}
		{/if}
	</div>
{:else}
	<div class="space-y-3">
		<p class="font-bold">
			{correctCount} of {cards.length}
			{kind === 'word' ? 'words are now marked as learned.' : 'words now appear in characters.'}
		</p>
		<button type="button" class="btn btn-sm" onclick={onclose}>Back to the review</button>
	</div>
{/if}
