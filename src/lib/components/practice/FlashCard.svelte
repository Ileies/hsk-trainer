<script lang="ts" module>
	export type Outcome = 'correct' | 'typo' | 'wrong' | 'shown';
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import { Check, X } from '@lucide/svelte';
	import HanziWord from '../HanziWord.svelte';
	import ListenButton from '../ListenButton.svelte';

	interface Props {
		word: { hanzi: string; pinyin: string; hskLevel: number };
		english: string;
		/** Follows the level, for example "new word" */
		note?: string;
		/** How the card was answered, null while it is still a question */
		outcome: Outcome | null;
		typed?: string;
		/** Why the answer is wrong, in a few words */
		reason?: string | null;
		promptId?: string;
		corner?: Snippet;
		question?: Snippet;
		/** Below the answer */
		children?: Snippet;
	}

	let { word, english, note, outcome, typed, reason, promptId, corner, question, children }: Props =
		$props();

	const VERDICT: Record<Outcome, string> = {
		correct: 'Correct',
		typo: 'Correct, just a typo',
		wrong: 'Not quite',
		shown: 'Now you know it'
	};
</script>

<!-- Used by the practice page and by the start page, so that visitors see the real card -->
<div class="sheet px-5 py-5 sm:px-8 sm:py-7">
	<div class="flex min-h-9 items-center justify-between gap-4 text-sm text-base-content/75">
		<p>HSK {word.hskLevel}{note ? `, ${note}` : ''}</p>
		{@render corner?.()}
	</div>

	<p
		id={promptId}
		class="text-3xl leading-tight font-extrabold tracking-tight text-balance sm:text-4xl"
	>
		{english}
	</p>

	{#if outcome === null}
		<div class="mt-6">{@render question?.()}</div>
	{:else}
		<div class="mt-4" role="status">
			<p class="flex flex-wrap items-baseline gap-x-4 gap-y-1">
				<span
					class={[
						'inline-flex items-center gap-1.5 self-center text-xl font-bold',
						outcome === 'wrong' && 'text-brand',
						(outcome === 'correct' || outcome === 'typo') && 'text-hanzi'
					]}
				>
					{#if outcome === 'wrong'}
						<X size={22} strokeWidth={2.5} />
					{:else if outcome !== 'shown'}
						<Check size={22} strokeWidth={2.5} />
					{/if}
					{VERDICT[outcome]}
				</span>
				{#if outcome === 'wrong' || outcome === 'typo'}
					<span>
						<span class="text-base-content/75">You typed</span>
						<span class={outcome === 'wrong' ? 'line-through decoration-brand' : ''}
							>{typed || 'nothing'}</span
						>{#if reason}<span class="text-base-content/75">: {reason}</span>{/if}
					</span>
				{/if}
			</p>
			<p class="mt-4 flex items-end gap-3">
				<HanziWord
					hanzi={word.hanzi}
					pinyin={word.pinyin}
					size="clamp(3.25rem, 15vw, 5rem)"
					animate
				/>
				<ListenButton text={word.hanzi} class="mb-2" />
			</p>
		</div>
		{@render children?.()}
	{/if}
</div>
