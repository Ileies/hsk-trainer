<script lang="ts">
	import { reader, type Script } from '#lib/reader.svelte.js';
	import {
		capitalize,
		latinPunctuation,
		masteryOf,
		startsSentence,
		type StoryToken,
		type WordStates
	} from '#lib/stories.js';
	import { MASTERY_STYLE } from '#lib/mastery.js';

	interface Props {
		tokens: StoryToken[];
		states: WordStates;
		/** Which words show their meaning, by position in the sentence */
		glossed?: boolean[];
		script?: Exclude<Script, 'mixed'>;
		/** Position of a word to replace by a gap */
		gap?: number;
		highlight?: number;
		onword?: (index: number, anchor: HTMLElement) => void;
	}

	let {
		tokens,
		states,
		glossed = [],
		script = reader.script === 'mixed' ? 'pinyin' : reader.script,
		gap,
		highlight,
		onword
	}: Props = $props();

	let words = $derived(
		tokens.map((token, i) => {
			const mastery = masteryOf(token, states);
			const asHanzi = script !== 'pinyin' || mastery === 'hanzi';
			return {
				token,
				mastery,
				asHanzi,
				pinyin: startsSentence(tokens, i) ? capitalize(token.pinyin) : token.pinyin,
				before: script === 'pinyin' ? latinPunctuation(token.before) : token.before,
				after: script === 'pinyin' ? latinPunctuation(token.after) : token.after
			};
		})
	);
</script>

<!-- One line per word on purpose: whitespace between the spans would show up as gaps. -->
<p
	lang="zh-CN"
	class="flex flex-wrap items-start gap-y-1.5 {script === 'pinyin'
		? 'gap-x-1.5 text-lg'
		: 'gap-x-0.5 text-2xl'}"
>
	{#each words as { token, mastery, asHanzi, pinyin, before, after }, i (i)}
		<span class="inline-flex items-start">
			{#if before}{@render punctuation(before)}{/if}
			{#if i === gap}
				<span class="mx-1 mt-auto w-14 border-b-2 border-primary" aria-label="missing word"
					>&nbsp;</span
				>
			{:else}
				<svelte:element
					this={onword ? 'button' : 'span'}
					type={onword ? 'button' : undefined}
					role={onword ? undefined : 'text'}
					class="inline-flex flex-col items-center rounded px-0.5 leading-snug {onword
						? 'cursor-pointer transition-colors hover:bg-base-300'
						: ''} {highlight === i ? 'bg-warning/40' : ''} {MASTERY_STYLE[mastery].text}"
					onclick={onword
						? (e: MouseEvent) => onword(i, e.currentTarget as HTMLElement)
						: undefined}
				>
					{#if script === 'both'}
						<span class="text-xs text-base-content/70"
							>{mastery === 'hanzi' ? '\u00a0' : pinyin}</span
						>
					{/if}
					<span class={asHanzi ? 'hanzi' : ''}>{asHanzi ? token.text : pinyin}</span>
					{#if glossed[i]}
						<span lang="en" class="max-w-28 text-center text-xs leading-tight text-base-content/75"
							>{token.gloss}</span
						>
					{/if}
				</svelte:element>
			{/if}
			{#if after}{@render punctuation(after)}{/if}
		</span>
	{/each}
</p>

{#snippet punctuation(text: string)}
	<span class="inline-flex flex-col leading-snug text-base-content/70">
		{#if script === 'both'}<span class="text-xs">&nbsp;</span>{/if}
		<span class={script === 'pinyin' ? '' : 'hanzi'}>{text}</span>
	</span>
{/snippet}
