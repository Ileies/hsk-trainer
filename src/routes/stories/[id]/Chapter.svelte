<script lang="ts">
	import { onMount } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { goto, invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import {
		ArrowLeft,
		Check,
		Languages,
		MessageCircle,
		Play,
		SlidersHorizontal,
		Square,
		Volume2
	} from '@lucide/svelte';
	import { reportApiFailure, reportClientError } from '#lib/api.js';
	import { HELPS, RATES, SCRIPTS, reader } from '#lib/reader.svelte.js';
	import { speech } from '#lib/speech.svelte.js';
	import {
		chineseText,
		masteryOf,
		wordKey,
		type StoryToken,
		type WordState,
		type WordStates
	} from '#lib/stories.js';
	import type { PageData } from './$types';
	import AskPanel from './AskPanel.svelte';
	import Questions from './Questions.svelte';
	import Review, { type ReviewCard, type ReviewKind } from './Review.svelte';
	import Sentence from './Sentence.svelte';
	import WordCard from './WordCard.svelte';

	let { data }: { data: PageData } = $props();

	/** With fading help, a new word shows its meaning this many times per chapter. */
	const FADE_AFTER = 2;
	const MAX_REVIEW_CARDS = 10;

	// Overwritten locally when a word is marked, replaced when the page data reloads
	let states = $derived<WordStates>({ ...data.states });

	let paragraphs = $derived.by(() => {
		let index = 0;
		return data.chapter.paragraphs.map((sentences) =>
			sentences.map((sentence) => ({ sentence, index: index++ }))
		);
	});
	let sentences = $derived(data.chapter.paragraphs.flat());

	let glossed = $derived.by(() => {
		const seen: Record<string, number> = {};
		return sentences.map(({ tokens }) =>
			tokens.map((token) => {
				if (reader.help === 'off' || !token.gloss) return false;
				if (masteryOf(token, states) !== 'new') return false;
				seen[token.text] = (seen[token.text] ?? 0) + 1;
				return reader.help === 'always' || seen[token.text] <= FADE_AFTER;
			})
		);
	});

	let translateAll = $state(false);
	const translated = new SvelteSet<number>();
	const lookedUp = new SvelteSet<number>();

	let openWord = $state.raw<{
		sentence: number;
		index: number;
		token: StoryToken;
		anchor: HTMLElement;
	} | null>(null);
	let asking = $state.raw<{ sentence: number; token?: StoryToken; index?: number } | null>(null);
	let failure = $state('');

	onMount(() => {
		reader.load();
		speech.init();
		return () => {
			playing = null;
			speech.stop();
		};
	});

	// --- Listening ---

	let playing = $state<number | null>(null);
	const rows: Record<number, HTMLElement> = {};

	async function playFrom(start: number) {
		for (let i = start; i < sentences.length; i++) {
			playing = i;
			rows[i]?.scrollIntoView({ block: 'center', behavior: 'smooth' });
			// Interrupted: whoever interrupted has already set `playing`
			if (!(await speech.speak(chineseText(sentences[i].tokens), reader.rate))) return;
		}
		playing = null;
	}

	function stop() {
		playing = null;
		speech.stop();
	}

	async function playOne(index: number) {
		playing = index;
		if (await speech.speak(chineseText(sentences[index].tokens), reader.rate)) playing = null;
	}

	// --- Words ---

	function showWord(sentence: number, index: number, anchor: HTMLElement) {
		const token = sentences[sentence].tokens[index];
		openWord = { sentence, index, token, anchor };
		if (token.isVocab) token.vocabIds.forEach((id) => lookedUp.add(id));
	}

	function setStates(keys: (number | string)[], state: WordState) {
		states = { ...states, ...Object.fromEntries(keys.map((key) => [key, state])) };
	}

	async function post(label: string, body: object): Promise<boolean> {
		failure = '';
		try {
			const res = await fetch(`/api/${label}`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(body)
			});
			if (res.ok) return true;
			failure = await reportApiFailure(label, res);
		} catch (err) {
			reportClientError(label, err);
			failure = 'the server could not be reached';
		}
		return false;
	}

	async function markLearned(token: StoryToken, learned: boolean) {
		openWord = null;
		const { vocabIds } = token;
		const state = { learned, hanziLearned: false };
		if (!token.isVocab) await markOwn(token, state);
		else if (await post('story-word-learned', { vocabIds, learned })) setStates(vocabIds, state);
	}

	async function markHanzi(token: StoryToken, hanziLearned: boolean) {
		openWord = null;
		const { vocabIds } = token;
		const state = { learned: true, hanziLearned };
		if (!token.isVocab) await markOwn(token, state);
		else if (await post('story-hanzi', { vocabIds, hanziLearned })) setStates(vocabIds, state);
	}

	/** Names and words outside the vocabulary */
	async function markOwn(token: StoryToken, state: WordState) {
		const word = wordKey(token);
		if (await post('story-word', { word, ...state })) setStates([word], state);
	}

	// --- Review ---

	/** One card per word: looked-up words first, then the most frequent ones. */
	function collectCards(kind: ReviewKind): ReviewCard[] {
		const cards: Record<number, { card: ReviewCard; count: number }> = {};
		for (const sentence of sentences) {
			sentence.tokens.forEach((token, tokenIndex) => {
				if (!token.isVocab || token.vocabIds.length !== 1) return;
				const id = token.vocabIds[0];
				const mastery = masteryOf(token, states);
				const wanted =
					kind === 'word' ? mastery === 'new' || lookedUp.has(id) : mastery === 'pinyin';
				if (!wanted) return;
				if (cards[id]) cards[id].count++;
				else {
					const card = { word: data.vocab[id], sentence, tokenIndex, gloss: token.gloss };
					cards[id] = { card, count: 1 };
				}
			});
		}
		const weight = ({ card, count }: { card: ReviewCard; count: number }) =>
			count + (lookedUp.has(card.word.id) ? 1000 : 0);
		return Object.values(cards)
			.sort((a, b) => weight(b) - weight(a))
			.slice(0, MAX_REVIEW_CARDS)
			.map(({ card }) => card);
	}

	let wordCards = $derived(collectCards('word'));
	let hanziCards = $derived(collectCards('hanzi'));
	// A snapshot, because the lists above shrink with every correct answer
	let review = $state.raw<{ kind: ReviewKind; cards: ReviewCard[] } | null>(null);

	// --- Finish ---

	let isLast = $derived(data.current === data.chapters.length - 1);
	let done = $derived(data.chapters[data.current].done);
	let finishing = $state(false);

	const chapterHref = (chapter: number) =>
		`${resolve('/stories/[id]', { id: data.story.id })}?chapter=${chapter + 1}`;

	async function finish() {
		finishing = true;
		if (done || (await post('story-progress', { storyId: data.story.id, chapter: data.current }))) {
			if (isLast) await invalidateAll();
			else await goto(chapterHref(data.current + 1));
		}
		finishing = false;
	}
</script>

<svelte:window
	onscroll={() => (openWord = null)}
	onresize={() => (openWord = null)}
	onkeydown={(e) => {
		if (e.key === 'Escape') openWord = null;
	}}
/>

<div class="mx-auto max-w-2xl space-y-6 pb-8">
	<header class="space-y-3">
		<a href={resolve('/stories')} class="btn gap-1 px-0 btn-link btn-sm">
			<ArrowLeft size={14} /> All stories
		</a>
		<div>
			<h1 class="text-3xl font-bold">
				{reader.script === 'pinyin' ? data.story.title.pinyin : data.story.title.hanzi}
			</h1>
			<p class="text-base-content/70">{data.story.title.english} (HSK {data.story.hskLevel})</p>
		</div>
		{#if data.chapters.length > 1}
			<nav class="flex flex-wrap gap-2" aria-label="Chapters">
				{#each data.chapters as chapter, i (i)}
					<a
						href={chapterHref(i)}
						class="btn btn-sm {i === data.current ? 'btn-primary' : ''}"
						aria-current={i === data.current ? 'page' : undefined}
						title={chapter.title?.english}
					>
						{#if chapter.done}<Check size={14} aria-label="Finished" />{/if}
						{i + 1}
					</a>
				{/each}
			</nav>
		{/if}
	</header>

	<div class="flex flex-wrap items-center gap-2">
		{#if speech.available}
			{#if playing === null}
				<button type="button" class="btn btn-sm" onclick={() => playFrom(0)}>
					<Play size={14} /> Listen
				</button>
			{:else}
				<button type="button" class="btn btn-sm" onclick={stop}><Square size={14} /> Stop</button>
			{/if}
		{/if}
		<button
			type="button"
			class="btn btn-sm {translateAll ? 'btn-active' : ''}"
			aria-pressed={translateAll}
			onclick={() => (translateAll = !translateAll)}
		>
			<Languages size={14} /> Translation
		</button>
		<details class="group w-full sm:w-auto sm:flex-1">
			<summary class="btn list-none btn-sm"><SlidersHorizontal size={14} /> Display</summary>
			<div class="mt-2 space-y-3 rounded-box bg-base-100 p-4 text-sm shadow-sm">
				{@render choice('Script', SCRIPTS, reader.script, (script) => reader.set({ script }))}
				{@render choice('Meanings', HELPS, reader.help, (help) => reader.set({ help }))}
				{#if speech.available}
					{@render choice(
						'Speed',
						RATES.map((rate) => ({ id: rate, label: `${rate}x`, hint: '' })),
						reader.rate,
						(rate) => reader.set({ rate })
					)}
				{/if}
			</div>
		</details>
	</div>

	{#if data.chapter.title}
		<h2 class="text-xl font-semibold">
			{reader.script === 'pinyin' ? data.chapter.title.pinyin : data.chapter.title.hanzi}
			<span class="block text-sm font-normal text-base-content/60">
				{data.chapter.title.english}
			</span>
		</h2>
	{/if}

	<article class="space-y-8">
		{#each paragraphs as paragraph, p (p)}
			<div class="space-y-3">
				{#each paragraph as { sentence, index } (index)}
					<div
						bind:this={rows[index]}
						class="-mx-2 rounded-box px-2 py-1 transition-colors {playing === index
							? 'bg-primary/10'
							: ''}"
					>
						<div class="flex items-start gap-2">
							<div class="min-w-0 flex-1">
								<Sentence
									tokens={sentence.tokens}
									{states}
									glossed={glossed[index]}
									highlight={openWord?.sentence === index ? openWord.index : undefined}
									onword={(i, anchor) => showWord(index, i, anchor)}
								/>
							</div>
							<div class="flex shrink-0 text-base-content/50">
								{#if speech.available}
									<button
										type="button"
										class="btn btn-square btn-ghost btn-xs"
										aria-label="Listen to this sentence"
										onclick={() => playOne(index)}
									>
										<Volume2 size={14} />
									</button>
								{/if}
								<button
									type="button"
									class="btn btn-square btn-ghost btn-xs"
									aria-label="Translate this sentence"
									aria-pressed={translated.has(index)}
									onclick={() => {
										if (!translated.delete(index)) translated.add(index);
									}}
								>
									<Languages size={14} />
								</button>
								<button
									type="button"
									class="btn btn-square btn-ghost btn-xs"
									aria-label="Ask about this sentence"
									onclick={() =>
										(asking =
											asking?.sentence === index && !asking.token ? null : { sentence: index })}
								>
									<MessageCircle size={14} />
								</button>
							</div>
						</div>
						{#if translateAll || translated.has(index)}
							<p class="mt-1 text-sm text-base-content/70">{sentence.english}</p>
						{/if}
						{#if asking?.sentence === index}
							{#key asking}
								<AskPanel
									storyId={data.story.id}
									chapter={data.current}
									sentence={index}
									token={asking.token}
									tokenIndex={asking.index}
									onclose={() => (asking = null)}
								/>
							{/key}
						{/if}
					</div>
				{/each}
			</div>
		{/each}
	</article>

	{#if data.chapter.questions.length > 0}
		<section class="space-y-4 border-t border-base-300 pt-6">
			<h2 class="text-xl font-semibold">Did you get it?</h2>
			<Questions questions={data.chapter.questions} />
		</section>
	{/if}

	{#if review || wordCards.length > 0 || hanziCards.length > 0}
		<section class="space-y-4 border-t border-base-300 pt-6">
			<h2 class="text-xl font-semibold">Review the words</h2>
			{#if review}
				<Review
					cards={review.cards}
					kind={review.kind}
					{states}
					oncorrect={(id) => {
						lookedUp.delete(id);
						setStates([id], {
							learned: true,
							hanziLearned: review?.kind === 'hanzi' || Boolean(states[id]?.hanziLearned)
						});
					}}
					onclose={() => (review = null)}
				/>
			{:else}
				<p class="text-sm text-base-content/70">
					Type the pinyin from memory. Correct answers count for your progress.
				</p>
				<div class="flex flex-wrap gap-2">
					{#if wordCards.length > 0}
						<button
							type="button"
							class="btn btn-sm"
							onclick={() => (review = { kind: 'word', cards: wordCards })}
						>
							Practice words ({wordCards.length})
						</button>
					{/if}
					{#if hanziCards.length > 0}
						<button
							type="button"
							class="btn btn-sm"
							onclick={() => (review = { kind: 'hanzi', cards: hanziCards })}
						>
							Read characters ({hanziCards.length})
						</button>
					{/if}
				</div>
			{/if}
		</section>
	{/if}

	<footer class="flex flex-wrap items-center gap-3 border-t border-base-300 pt-6">
		{#if done && isLast}
			<p class="flex items-center gap-2 font-medium"><Check size={18} /> Finished</p>
			<a href={resolve('/stories')} class="btn btn-primary">Choose the next story</a>
		{:else}
			<button type="button" class="btn btn-primary" disabled={finishing} onclick={finish}>
				{isLast ? 'Finish story' : done ? 'Next chapter' : 'Finish and go to the next chapter'}
			</button>
		{/if}
	</footer>
</div>

{#if failure}
	<div class="toast z-50" role="alert">
		<div class="alert alert-error">
			Not saved: {failure}
			<button type="button" class="btn btn-ghost btn-xs" onclick={() => (failure = '')}
				>Close</button
			>
		</div>
	</div>
{/if}

{#if openWord}
	{@const { sentence, index, token, anchor } = openWord}
	<WordCard
		{token}
		{anchor}
		vocab={data.vocab}
		{states}
		onclose={() => (openWord = null)}
		onask={() => {
			asking = { sentence, token, index };
			openWord = null;
		}}
		onlearned={(learned) => markLearned(token, learned)}
		onhanzi={(hanziLearned) => markHanzi(token, hanziLearned)}
	/>
{/if}

{#snippet choice<T extends string | number>(
	label: string,
	options: readonly { id: T; label: string; hint: string }[],
	current: T,
	onselect: (id: T) => void
)}
	<fieldset>
		<legend class="mb-1 font-medium">{label}</legend>
		<div class="join">
			{#each options as option (option.id)}
				<button
					type="button"
					class="btn join-item btn-sm {option.id === current ? 'btn-primary' : ''}"
					aria-pressed={option.id === current}
					onclick={() => onselect(option.id)}>{option.label}</button
				>
			{/each}
		</div>
		{#if options.find((o) => o.id === current)?.hint}
			<p class="mt-1 text-xs text-base-content/60">
				{options.find((o) => o.id === current)?.hint}
			</p>
		{/if}
	</fieldset>
{/snippet}
