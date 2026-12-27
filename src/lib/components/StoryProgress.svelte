<script lang="ts">
	import { MASTERY_STYLE } from '#lib/mastery.js';
	import { MASTERY, type Mastery } from '#lib/stories.js';
	import MasteryBar from './MasteryBar.svelte';

	interface Props {
		counts: Record<Mastery, number>;
		/** Sentences that are shown in Chinese */
		readable: number;
		sentences: number;
	}

	let { counts, readable, sentences }: Props = $props();
</script>

<MasteryBar {counts} />
<p class="flex flex-wrap gap-x-4 gap-y-1 text-sm text-base-content/80">
	{#each MASTERY as mastery (mastery)}
		<span class="flex items-center gap-1.5">
			<span class="size-2 rounded-full {MASTERY_STYLE[mastery].fill}"></span>
			{counts[mastery]}
			{MASTERY_STYLE[mastery].label}
		</span>
	{/each}
	<span class="ml-auto font-bold text-hanzi">
		{readable} of {sentences} sentences in Chinese
	</span>
</p>
