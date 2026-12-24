<script lang="ts">
	import { MessageCircle, Volume2, X } from '@lucide/svelte';
	import { masteryOf, type StoryToken, type StoryVocab, type WordState } from '#lib/stories.js';
	import { speech } from '#lib/speech.svelte.js';
	import { reader } from '#lib/reader.svelte.js';

	interface Props {
		token: StoryToken;
		anchor: HTMLElement;
		vocab: Record<number, StoryVocab>;
		states: Record<number, WordState>;
		onclose: () => void;
		onask: () => void;
		onlearned: (learned: boolean) => void;
		onhanzi: (hanziLearned: boolean) => void;
	}

	let { token, anchor, vocab, states, onclose, onask, onlearned, onhanzi }: Props = $props();

	const WIDTH = 288;
	const MARGIN = 8;
	/** The navigation covers this much: at the bottom on small screens, at the top on others */
	const NAV_HEIGHT = 64;

	let height = $state(0);
	let position = $derived.by(() => {
		const rect = anchor.getBoundingClientRect();
		const navAtBottom = window.matchMedia('(max-width: 767px)').matches;
		const minTop = MARGIN + (navAtBottom ? 0 : NAV_HEIGHT);
		const maxBottom = window.innerHeight - MARGIN - (navAtBottom ? NAV_HEIGHT : 0);
		const left = Math.max(
			MARGIN,
			Math.min(rect.left + rect.width / 2 - WIDTH / 2, window.innerWidth - WIDTH - MARGIN)
		);
		const below = rect.bottom + MARGIN;
		const fitsBelow = below + height <= maxBottom;
		const top = fitsBelow ? below : Math.max(minTop, rect.top - height - MARGIN);
		return `left:${left}px;top:${top}px;width:${WIDTH}px`;
	});

	let words = $derived(token.vocabIds.map((id) => vocab[id]).filter(Boolean));
	let mastery = $derived(masteryOf(token.vocabIds, states));
	let isCompound = $derived(words.length > 1 || (words.length === 1 && !token.markable));
</script>

<button
	type="button"
	class="fixed inset-0 z-40 cursor-default"
	aria-label="Close word details"
	onclick={onclose}
></button>

<div
	role="dialog"
	aria-label="Word details"
	bind:clientHeight={height}
	class="fixed z-50 space-y-3 rounded-box border border-base-300 bg-base-100 p-4 shadow-2xl"
	style={position}
>
	<div class="flex items-start justify-between gap-2">
		<div class="min-w-0">
			<div class="hanzi text-4xl leading-tight font-bold text-primary">{token.text}</div>
			<div class="text-base-content/70">{token.pinyin}</div>
		</div>
		<div class="flex shrink-0">
			{#if speech.available}
				<button
					type="button"
					class="btn btn-square btn-ghost btn-sm"
					aria-label="Listen"
					onclick={() => speech.speak(token.text, reader.rate)}
				>
					<Volume2 size={16} />
				</button>
			{/if}
			<button
				type="button"
				class="btn btn-square btn-ghost btn-sm"
				aria-label="Close"
				onclick={onclose}
			>
				<X size={16} />
			</button>
		</div>
	</div>

	<div>
		<div class="font-medium">{token.gloss || 'Name'}</div>
		{#each words as word (word.id)}
			<div class="mt-1 text-sm text-base-content/60">
				{#if isCompound}<span class="hanzi">{word.hanzi}</span> {word.pinyin}:{/if}
				{word.english}
				<span class="badge badge-ghost badge-xs">HSK {word.hskLevel}</span>
			</div>
		{/each}
	</div>

	<div class="flex flex-col gap-1.5">
		{#if token.markable}
			{#if mastery === 'new'}
				<button type="button" class="btn btn-sm btn-primary" onclick={() => onlearned(true)}>
					I know this word
				</button>
			{:else if mastery === 'pinyin'}
				<button type="button" class="btn btn-sm btn-primary" onclick={() => onhanzi(true)}>
					I can read the characters
				</button>
				<button type="button" class="btn btn-ghost btn-sm" onclick={() => onlearned(false)}>
					I forgot this word
				</button>
			{:else}
				<button type="button" class="btn btn-ghost btn-sm" onclick={() => onhanzi(false)}>
					I forgot the characters
				</button>
			{/if}
		{/if}
		<button type="button" class="btn btn-ghost btn-sm" onclick={onask}>
			<MessageCircle size={14} />
			Ask about this word
		</button>
	</div>
</div>
