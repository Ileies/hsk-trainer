<script lang="ts">
	import { onMount } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { goto, invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import {
		ArrowLeft,
		Check,
		Ellipsis,
		Languages,
		MessageCircle,
		PartyPopper,
		Pencil,
		Play,
		RefreshCw,
		SlidersHorizontal,
		Square,
		Volume2
	} from '@lucide/svelte';
	import { reportApiFailure, reportClientError } from '#lib/api.js';
	import { HELPS, RATES, SCRIPTS, reader } from '#lib/reader.svelte.js';
	import { speech } from '#lib/speech.svelte.js';
	import {
		chineseText,
		linkedWords,
		masteryOf,
		stateKeys,
		unreadWords,
		wordKey,
		type StoryToken,
		type WordState,
		type WordStates
	} from '#lib/stories.js';
	import type { PageData } from './$types';
	import StoryProgress from '#lib/components/StoryProgress.svelte';
	import AskPanel from './AskPanel.svelte';
	import MixedSentence from '#lib/components/MixedSentence.svelte';
	import Questions from './Questions.svelte';
	import Review, { type ReviewCard, type ReviewKind } from './Review.svelte';
	import Sentence from '#lib/components/Sentence.svelte';
	import WordCard from './WordCard.svelte';
	import { turnOver } from '#lib/transitions.js';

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
				if (!token.gloss || masteryOf(token, states) !== 'new') return false;
				// A sentence that has turned into Chinese no longer shows the English
				if (reader.script === 'mixed') return true;
				if (reader.help === 'off') return false;
				seen[token.text] = (seen[token.text] ?? 0) + 1;
				return reader.help === 'always' || seen[token.text] <= FADE_AFTER;
			})
		);
	});

	// --- Turning into Chinese ---

	const readableIn = (known: WordStates) =>
		sentences.map((sentence) => unreadWords(sentence, known).length === 0);
	let readable = $derived(readableIn(states));
	let readableCount = $derived(readable.filter(Boolean).length);
	let wordCounts = $derived.by(() => {
		const counts = { new: 0, pinyin: 0, hanzi: 0 };
		const words = new Map(sentences.flatMap(linkedWords).map((word) => [wordKey(word), word]));
		for (const word of words.values()) counts[masteryOf(word, states)]++;
		return counts;
	});
	/** Sentences shown in the other language than the learner's progress asks for */
	const turnedByHand = new SvelteSet<number>();

	/** How many more sentences are readable once the learner can read this word */
	function turnsWith(token: StoryToken): number {
		const state = { learned: true, hanziLearned: true };
		const known = Object.fromEntries(stateKeys(token).map((key) => [key, state]));
		return readableIn({ ...states, ...known }).filter(Boolean).length - readableCount;
	}

	let openMenu = $state<number | null>(null);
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

	const markLearned = (token: StoryToken, learned: boolean) =>
		mark(token, { learned, hanziLearned: false }, 'story-word-learned', { learned });

	const markHanzi = (token: StoryToken, hanziLearned: boolean) =>
		mark(token, { learned: true, hanziLearned }, 'story-hanzi', { hanziLearned });

	/** Shows the change right away and takes it back when it could not be saved. */
	async function mark(token: StoryToken, state: WordState, vocabApi: string, change: object) {
		openWord = null;
		const keys = stateKeys(token);
		const before = states;
		setStates(keys, state);
		const saved = token.isVocab
			? await post(vocabApi, { vocabIds: token.vocabIds, ...change })
			: // Names and words outside the vocabulary
				await post('story-word', { word: wordKey(token), ...state });
		if (saved) return;
		const restored = { ...states };
		for (const key of keys) {
			if (before[key]) restored[key] = before[key];
			else delete restored[key];
		}
		states = restored;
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

	let listHref = $derived(resolve(data.story.official ? '/stories' : '/stories/community'));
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
		<div class="flex items-center justify-between gap-4">
			<a
				href={listHref}
				class="inline-flex items-center gap-1.5 text-base-content/80 underline-offset-4 hover:underline"
			>
				<ArrowLeft size={18} />
				{data.story.official ? 'All stories' : 'Community stories'}
			</a>
			{#if data.story.canEdit}
				<a href={resolve('/stories/write/[[id]]', { id: data.story.id })} class="btn btn-sm">
					<Pencil size={14} /> Edit
				</a>
			{/if}
		</div>
		<div>
			<h1 class={reader.script === 'pinyin' ? 'page-title' : 'hanzi text-5xl leading-tight'}>
				{reader.script === 'pinyin' ? data.story.title.pinyin : data.story.title.hanzi}
			</h1>
			<p class="mt-1 text-xl">
				<strong>{data.story.title.english}</strong>
				<span class="text-base-content/75">
					HSK {data.story.hskLevel}{data.story.authorName && `, by ${data.story.authorName}`}
				</span>
			</p>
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
		<details class="open:w-full sm:flex-1 sm:open:w-auto">
			<summary class="btn list-none btn-sm"><SlidersHorizontal size={14} /> Display</summary>
			<div class="mt-2 space-y-3 sheet p-4 text-sm">
				{@render choice('Script', SCRIPTS, reader.script, (script) => reader.set({ script }))}
				{#if reader.script !== 'mixed'}
					{@render choice('Meanings', HELPS, reader.help, (help) => reader.set({ help }))}
				{/if}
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
		<h2 class={['text-2xl', reader.script === 'pinyin' ? 'font-bold' : 'hanzi']}>
			{reader.script === 'pinyin' ? data.chapter.title.pinyin : data.chapter.title.hanzi}
			<span class="block font-sans text-base font-normal text-base-content/75">
				{data.chapter.title.english}
			</span>
		</h2>
	{/if}

	<div class="sticky top-0 z-10 -mx-2 space-y-2 bg-base-100 px-2 py-3 md:top-16">
		<StoryProgress counts={wordCounts} readable={readableCount} sentences={sentences.length} />
	</div>

	{#if reader.script === 'mixed' && readableCount === 0}
		<p class="text-base-content/80">
			Tap a word to learn it. When you can read the characters of all words in a sentence, it turns
			into Chinese. A golden word is the last one missing.
		</p>
	{/if}

	<article class="sheet space-y-6 px-4 py-5 sm:px-10 sm:py-8">
		{#each paragraphs as paragraph, p (p)}
			<div class="space-y-1.5">
				{#each paragraph as { sentence, index } (index)}
					{@const inChinese = readable[index] !== turnedByHand.has(index)}
					<div
						bind:this={rows[index]}
						class="-mx-2 rounded-box px-2 transition-colors {playing === index
							? 'bg-pinyin/10'
							: ''}"
					>
						<div class="flex items-start gap-1">
							<div class="min-w-0 flex-1">
								{#if reader.script === 'mixed' && !inChinese}
									<div in:turnOver>
										<MixedSentence
											{sentence}
											{states}
											highlight={openWord?.sentence === index ? openWord.index : undefined}
											onword={(i, anchor) => showWord(index, i, anchor)}
										/>
									</div>
								{:else}
									<div in:turnOver class="rounded-box py-1">
										<Sentence
											tokens={sentence.tokens}
											{states}
											script={reader.script === 'mixed'
												? sentence.tokens.every((token) => masteryOf(token, states) === 'hanzi')
													? 'hanzi'
													: 'both'
												: reader.script}
											glossed={glossed[index]}
											highlight={openWord?.sentence === index ? openWord.index : undefined}
											onword={(i, anchor) => showWord(index, i, anchor)}
										/>
									</div>
								{/if}
							</div>
							<button
								type="button"
								class="btn mt-1.5 btn-square text-base-content/70 btn-ghost btn-xs"
								aria-label="More for this sentence"
								aria-expanded={openMenu === index}
								onclick={() => (openMenu = openMenu === index ? null : index)}
							>
								<Ellipsis size={16} />
							</button>
						</div>
						{#if openMenu === index}
							<div class="flex flex-wrap gap-1 pb-1">
								{#if speech.available}
									<button type="button" class="btn btn-xs" onclick={() => playOne(index)}>
										<Volume2 size={14} /> Listen
									</button>
								{/if}
								{#if reader.script === 'mixed'}
									<button
										type="button"
										class="btn btn-xs"
										onclick={() => {
											if (!turnedByHand.delete(index)) turnedByHand.add(index);
										}}
									>
										<RefreshCw size={14} />
										{inChinese ? 'Turn back' : 'Turn into Chinese'}
									</button>
								{/if}
								<button
									type="button"
									class="btn btn-xs"
									aria-pressed={translated.has(index)}
									onclick={() => {
										if (!translated.delete(index)) translated.add(index);
									}}
								>
									<Languages size={14} /> Translate
								</button>
								<button
									type="button"
									class="btn btn-xs"
									onclick={() =>
										(asking =
											asking?.sentence === index && !asking.token ? null : { sentence: index })}
								>
									<MessageCircle size={14} /> Ask
								</button>
							</div>
						{/if}
						{#if translateAll || translated.has(index)}
							<p class="mt-1 text-base-content/80">{sentence.english}</p>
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

	{#if readableCount === sentences.length}
		<div class="flex items-center gap-3 rounded-box bg-hanzi/10 p-4 text-hanzi" role="status">
			<PartyPopper size={24} class="shrink-0" />
			<p>
				<span class="hanzi text-2xl">太棒了！</span>
				You can read this whole {data.chapters.length > 1 ? 'chapter' : 'story'} in Chinese.
			</p>
		</div>
	{/if}

	{#if data.chapter.questions.length > 0}
		<section class="space-y-4 border-t border-base-300 pt-6">
			<h2 class="text-2xl font-extrabold tracking-tight">Did you get it?</h2>
			<Questions questions={data.chapter.questions} />
		</section>
	{/if}

	{#if review || wordCards.length > 0 || hanziCards.length > 0}
		<section class="space-y-4 border-t border-base-300 pt-6">
			<h2 class="text-2xl font-extrabold tracking-tight">Review the words</h2>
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
				<p class="text-base-content/80">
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
			<a href={listHref} class="btn btn-primary">Choose the next story</a>
		{:else}
			<button type="button" class="btn btn-primary btn-lg" disabled={finishing} onclick={finish}>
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
		turns={reader.script === 'mixed' ? turnsWith(token) : 0}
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
		<legend class="mb-1 font-bold">{label}</legend>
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
			<p class="mt-1 text-sm text-base-content/75">
				{options.find((o) => o.id === current)?.hint}
			</p>
		{/if}
	</fieldset>
{/snippet}
