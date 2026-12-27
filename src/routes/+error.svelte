<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import HanziWord from '#lib/components/HanziWord.svelte';

	let signedIn = $derived(Boolean(page.data.user));
</script>

<svelte:head><title>{page.status} - HSK Trainer</title></svelte:head>

<div
	class="mx-auto flex min-h-[70vh] max-w-md flex-col items-center justify-center px-4 text-center"
>
	<!-- "Wrong" -->
	<HanziWord hanzi="错" pinyin="cuò" size="6rem" />
	<h1 class="page-title mt-8">
		{page.status === 404 ? 'There is nothing here' : 'That did not work'}
	</h1>
	<p class="mt-2 text-base-content/80">{page.error?.message}</p>
	<div class="mt-6">
		{#if signedIn}
			<a href={resolve('/')} class="btn btn-primary">Go home</a>
		{:else}
			<a href={resolve('/login')} class="btn btn-primary">Sign in</a>
		{/if}
	</div>
</div>
