<script lang="ts">
	import { pop } from '#lib/transitions.js';

	interface Props {
		hanzi: string;
		/** One syllable for each character, separated by spaces */
		pinyin: string;
		/** What each character means on its own */
		glosses?: string[];
		/** Font size of the characters */
		size?: string;
		/** Lets the characters appear one after the other, for an answer */
		animate?: boolean;
		class?: string;
	}

	let {
		hanzi,
		pinyin,
		glosses,
		size = '5rem',
		animate = false,
		class: className = ''
	}: Props = $props();

	let columns = $derived.by(() => {
		const characters = [...hanzi];
		const syllables = pinyin.trim().split(/\s+/);
		if (characters.length !== syllables.length) return [{ text: hanzi, sound: pinyin }];
		return characters.map((text, i) => ({ text, sound: syllables[i] }));
	});
</script>

<!-- Printed like in a textbook: the sound above the character -->
<span class="inline-flex flex-wrap gap-x-[0.1em] gap-y-2 {className}" style:font-size={size}>
	{#each columns as { text, sound }, i (i)}
		<span
			class="inline-flex flex-col items-center"
			in:pop|global={animate ? { delay: i * 110 } : { ms: 0 }}
		>
			<span class="sound font-sans leading-tight font-medium text-pinyin">{sound}</span>
			<span lang="zh-CN" class="hanzi leading-none">{text}</span>
			{#if glosses?.[i]}
				<span class="sound mt-1 font-sans leading-tight">{glosses[i]}</span>
			{/if}
		</span>
	{/each}
</span>

<style>
	.sound {
		font-size: max(1.25rem, 0.32em);
	}
</style>
