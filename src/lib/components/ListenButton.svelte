<script lang="ts">
	import { onMount } from 'svelte';
	import { Volume2 } from '@lucide/svelte';
	import { reader } from '#lib/reader.svelte.js';
	import { speech } from '#lib/speech.svelte.js';

	let { text, class: className = '' }: { text: string; class?: string } = $props();

	onMount(() => {
		reader.load();
		speech.init();
	});
</script>

{#if speech.available}
	<button
		type="button"
		class="btn btn-square btn-ghost btn-sm {className}"
		aria-label="Listen to {text}"
		title="Listen"
		onclick={() => speech.speak(text, reader.rate)}
	>
		<Volume2 size={18} />
	</button>
{/if}
