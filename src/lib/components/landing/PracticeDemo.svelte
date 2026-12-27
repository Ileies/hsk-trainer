<script lang="ts">
	import { tick } from 'svelte';
	import { resolve } from '$app/paths';
	import { maskSentences } from '#lib/example-sentences.js';
	import { isCorrectPinyin, isObviousTypo } from '#lib/pinyin.js';
	import AnswerInput from '../practice/AnswerInput.svelte';
	import FlashCard, { type Outcome } from '../practice/FlashCard.svelte';
	import SessionBar from '../practice/SessionBar.svelte';
	import StarButton from '../StarButton.svelte';
	import AppWindow from './AppWindow.svelte';

	interface Word {
		hanzi: string;
		pinyin: string;
		pinyinPlain: string;
		english: string;
		hskLevel: number;
		exampleSentences: string | null;
	}

	let { levels }: { levels: { level: number; total: number; samples: Word[] }[] } = $props();

	let level = $state<number | null>(1);
	let forgiveTypos = $state(true);
	let index = $state(0);
	let answer = $state('');
	let typed = $state('');
	let outcome = $state<Outcome | null>(null);
	let hint = $state(false);
	let starred = $state<string[]>([]);
	let input: AnswerInput | undefined = $state();
	let nextButton: HTMLElement | undefined = $state();

	let selected = $derived(levels.filter((l) => level === null || l.level === level));
	let total = $derived(selected.reduce((sum, l) => sum + l.total, 0));
	let words = $derived(
		level === null ? selected.flatMap((l) => l.samples.slice(0, 1)) : (selected[0]?.samples ?? [])
	);
	let word = $derived(words.at(index));

	function show(newIndex: number) {
		index = newIndex;
		answer = '';
		outcome = null;
		hint = false;
	}

	async function reveal(result: Outcome) {
		typed = answer.trim();
		outcome = result;
		await tick();
		nextButton?.focus({ preventScroll: true });
	}

	function check(e: SubmitEvent) {
		e.preventDefault();
		if (!word || !answer.trim()) return;
		if (isCorrectPinyin(answer, word.pinyinPlain)) reveal('correct');
		else if (forgiveTypos && isObviousTypo(answer, word.pinyinPlain)) reveal('typo');
		else reveal('wrong');
	}

	async function next() {
		show(index + 1);
		await tick();
		input?.focus();
	}
</script>

<!-- The practice page with a few words of each level. Nothing is sent or saved. -->
<AppWindow page="/practice">
	<div class="p-4 sm:min-h-[34rem] sm:p-6">
		<SessionBar
			{level}
			onlevel={(selection) => {
				level = selection;
				show(0);
			}}
			{forgiveTypos}
			onforgive={() => (forgiveTypos = !forgiveTypos)}
			{total}
			done={index}
		/>

		{#if word}
			{#key word.hanzi}
				<FlashCard {word} english={word.english} note="new word" {outcome} {typed} promptId="demo">
					{#snippet corner()}
						<StarButton
							starred={starred.includes(word.hanzi)}
							onclick={() =>
								(starred = starred.includes(word.hanzi)
									? starred.filter((hanzi) => hanzi !== word.hanzi)
									: [...starred, word.hanzi])}
						/>
					{/snippet}
					{#snippet question()}
						<form onsubmit={check}>
							<AnswerInput bind:this={input} bind:value={answer} promptId="demo" />
						</form>
						<div class="mt-2 flex min-h-9 flex-wrap items-center gap-1">
							<button type="button" class="btn btn-ghost btn-sm" onclick={() => reveal('shown')}>
								I don't know
							</button>
							{#if word.exampleSentences}
								<button
									type="button"
									class="btn btn-ghost btn-sm"
									aria-expanded={hint}
									onclick={() => (hint = !hint)}
								>
									{hint ? 'Hide the hint' : 'Give me a hint'}
								</button>
							{/if}
						</div>
						{#if hint && word.exampleSentences}
							{@render sentences(maskSentences(word.exampleSentences, word))}
						{/if}
					{/snippet}

					<button
						type="button"
						bind:this={nextButton}
						class="btn mt-5 min-w-36 btn-primary btn-lg"
						onclick={next}>Next word</button
					>
					{#if word.exampleSentences && (outcome === 'wrong' || outcome === 'shown')}
						{@render sentences(word.exampleSentences)}
					{/if}
				</FlashCard>
			{/key}
		{:else}
			<div class="sheet px-6 py-10 text-center">
				<p class="page-title">That is how it works</p>
				<p class="mt-2 text-base-content/80">
					{(total - words.length).toLocaleString('en')} more words are waiting. With an account, the app
					remembers which ones you know.
				</p>
				<div class="mt-6 flex flex-wrap justify-center gap-2">
					<a href={resolve('/login')} class="btn btn-primary">Start for free</a>
					<button type="button" class="btn" onclick={() => show(0)}>Practice them again</button>
				</div>
			</div>
		{/if}
	</div>
</AppWindow>

{#snippet sentences(text: string)}
	<p
		class="mt-5 border-t border-base-300 pt-4 leading-relaxed whitespace-pre-line text-base-content/80"
	>
		{text}
	</p>
{/snippet}
