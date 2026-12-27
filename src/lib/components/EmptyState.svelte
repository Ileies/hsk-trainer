<script lang="ts">
	import type { Snippet } from 'svelte';
	import HanziWord from './HanziWord.svelte';

	let { title, text, children }: { title: string; text: string; children?: Snippet } = $props();
</script>

<div class="mx-auto flex max-w-sm flex-col items-center py-16 text-center">
	<!-- "Empty" -->
	<div class="mb-4 opacity-50" aria-hidden="true">
		<HanziWord hanzi="空" pinyin="kōng" size="4rem" />
	</div>
	<h2 class="text-xl font-bold">{title}</h2>
	<p class="mt-1 text-base-content/75">{text}</p>
	{#if children}<div class="mt-6 flex flex-wrap justify-center gap-2">
			{@render children()}
		</div>{/if}
</div>
