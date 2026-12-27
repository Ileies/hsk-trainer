<script lang="ts">
	/** `onRed` swaps the colors for use on the red cover */
	let { onRed = false }: { onRed?: boolean } = $props();
</script>

<span class="inline-flex items-center gap-2.5">
	<span
		class={[
			'hanzi grid size-9 place-items-center rounded-lg text-2xl leading-none',
			onRed ? 'bg-white text-brand' : 'bg-brand text-white'
		]}
		aria-hidden="true">汉</span
	>
	<span class="text-xl font-extrabold tracking-tight whitespace-nowrap">HSK Trainer</span>
</span>
