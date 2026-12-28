<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import HanziWord from '#lib/components/HanziWord.svelte';

	let notFound = $derived(page.status === 404);
	/** Our fault, so trying again can help. The message would only say "Internal Error". */
	let broken = $derived(page.status >= 500);

	/** Not in a new tab. Only the browser knows. */
	let canGoBack = $state(false);
	onMount(() => {
		canGoBack = history.length > 1;
	});
</script>

<svelte:head><title>{page.status} - HSK Trainer</title></svelte:head>

<div
	class="mx-auto flex min-h-[70vh] max-w-md flex-col items-center justify-center px-4 text-center"
>
	<!-- "Wrong" -->
	<HanziWord hanzi="错" pinyin="cuò" size="6rem" />
	<h1 class="page-title mt-8">
		{notFound ? 'There is nothing here' : 'That did not work'}
	</h1>
	{#if !notFound && !broken}
		<p class="mt-2 text-base-content/80">{page.error?.message}</p>
	{/if}
	<div class="mt-6 flex flex-wrap justify-center gap-2">
		{#if broken}
			<button class="btn btn-primary" onclick={() => location.reload()}>Reload</button>
			<a href={resolve('/')} class="btn">Home</a>
		{:else}
			<a href={resolve('/')} class="btn btn-primary">Home</a>
			{#if canGoBack}
				<button class="btn" onclick={() => history.back()}>Back</button>
			{/if}
		{/if}
	</div>
</div>
