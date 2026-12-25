<script lang="ts">
	import { MASTERY, type Mastery } from '#lib/stories.js';
	import { MASTERY_STYLE } from './mastery.js';

	/** How many words are at each step */
	let { counts, class: className = 'h-2' }: { counts: Record<Mastery, number>; class?: string } =
		$props();

	let total = $derived(counts.new + counts.pinyin + counts.hanzi || 1);
</script>

<div class="flex overflow-hidden rounded-full bg-base-300 {className}" aria-hidden="true">
	{#each MASTERY as mastery (mastery)}
		<div
			class="transition-[width] duration-700 ease-out motion-reduce:transition-none {MASTERY_STYLE[
				mastery
			].fill}"
			style:width="{(counts[mastery] / total) * 100}%"
		></div>
	{/each}
</div>
