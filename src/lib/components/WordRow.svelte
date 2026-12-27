<script lang="ts">
	import type { Snippet } from 'svelte';
	import { resolve } from '$app/paths';

	interface Props {
		word: { id: number; hanzi: string; pinyin: string; english: string; hskLevel: number };
		/** Search to return to from the word */
		query?: string;
		/** Small text after the level */
		note?: string;
		/** Buttons at the end of the row */
		children?: Snippet;
	}

	let { word, query = '', note, children }: Props = $props();

	let search = $derived(
		new URLSearchParams(query ? { id: String(word.id), q: query } : { id: String(word.id) })
	);
</script>

<li class="relative flex items-center gap-4 px-4 py-3 transition-colors hover:bg-base-200/60">
	<div class="min-w-0 flex-1 items-center gap-x-4 md:grid md:grid-cols-[22rem_1fr]">
		<div
			class="flex flex-wrap items-baseline gap-x-3 md:grid md:grid-cols-[9rem_1fr] md:items-center"
		>
			<!-- The link covers the whole row, buttons lie above it -->
			<a
				href="{resolve('/search')}?{search}"
				lang="zh-CN"
				class="hanzi text-3xl leading-tight whitespace-nowrap after:absolute after:inset-0"
				>{word.hanzi}</a
			>
			<span class="font-medium text-pinyin">{word.pinyin}</span>
		</div>
		<p class="text-sm text-base-content/80">{word.english}</p>
	</div>
	<div class="relative flex shrink-0 items-center gap-1">
		<span class="text-right text-xs text-base-content/70">
			HSK {word.hskLevel}
			{#if note}<span class="block">{note}</span>{/if}
		</span>
		{@render children?.()}
	</div>
</li>
