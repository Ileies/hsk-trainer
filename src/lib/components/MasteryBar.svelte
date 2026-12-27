<script lang="ts">
	import { MASTERY, type Mastery } from '#lib/stories.js';
	import { MASTERY_STYLE } from '#lib/mastery.js';

	interface Props {
		/** How many words are at each step */
		counts: Record<Mastery, number>;
		/** What is still new is either a part of the text (stories) or simply not reached yet */
		newAs?: 'part' | 'track';
		class?: string;
	}

	let { counts, newAs = 'part', class: className = 'h-2' }: Props = $props();

	let total = $derived(counts.new + counts.pinyin + counts.hanzi || 1);
	// Read from the left: what is known best comes first when the rest is only the track
	let parts = $derived<Mastery[]>(newAs === 'track' ? ['hanzi', 'pinyin'] : [...MASTERY]);
</script>

<div class="flex overflow-hidden rounded-full bg-base-300 {className}" aria-hidden="true">
	{#each parts as mastery (mastery)}
		<div
			class={[
				'transition-[width] duration-700 ease-out motion-reduce:transition-none',
				MASTERY_STYLE[mastery].fill,
				counts[mastery] > 0 && 'not-last:border-r-2 not-last:border-base-100'
			]}
			style:width="{(counts[mastery] / total) * 100}%"
		></div>
	{/each}
</div>
