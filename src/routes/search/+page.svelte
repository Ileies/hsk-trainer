<script lang="ts">
	import type { PageData } from './$types';
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { ArrowLeft, Check, Search, Star } from '@lucide/svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import HanziWord from '#lib/components/HanziWord.svelte';
	import ListenButton from '#lib/components/ListenButton.svelte';
	import StarButton from '#lib/components/StarButton.svelte';
	import WordRow from '#lib/components/WordRow.svelte';

	let { data }: { data: PageData } = $props();

	/** One for every way to search */
	const EXAMPLES = ['电', 'hao', 'nǚ', 'to eat'];

	let search = $derived(data.q);
	let starred = $derived(data.mode === 'detail' && Boolean(data.word.starred));

	let input: HTMLInputElement | undefined = $state();

	onMount(() => {
		// On a phone, the keyboard would cover half of the page
		if (!data.q && matchMedia('(pointer: fine)').matches) input?.focus();
	});

	const searchUrl = (q: string) => `${resolve('/search')}?q=${encodeURIComponent(q)}`;

	async function toggleStar(wordId: number) {
		starred = !starred;
		await fetch('/api/star', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ wordId, starred })
		});
	}
</script>

<svelte:head>
	{#if data.mode === 'detail'}
		<title>{data.word.hanzi}: {data.word.english} - HSK Trainer</title>
	{:else if data.q}
		<title>Search: {data.q} - HSK Trainer</title>
	{:else}
		<title>Find a word - HSK Trainer</title>
	{/if}
</svelte:head>

{#if data.mode === 'detail'}
	{@const { word } = data}
	{#if data.q}
		<!-- eslint-disable svelte/no-navigation-without-resolve -- resolved in searchUrl() -->
		<a
			href={searchUrl(data.q)}
			class="mb-6 inline-flex items-center gap-1.5 text-base-content/80 underline-offset-4 hover:underline"
		>
			<ArrowLeft size={18} /> Results for "{data.q}"
		</a>
		<!-- eslint-enable svelte/no-navigation-without-resolve -->
	{/if}

	<article class="sheet p-6 sm:p-10">
		<div class="flex items-start justify-between gap-4">
			<p class="flex items-center gap-4 text-base-content/75">
				HSK {word.hskLevel}
				{#if word.learned}
					<span class="inline-flex items-center gap-1 font-bold text-hanzi">
						<Check size={18} /> Learned
					</span>
				{/if}
			</p>
			<div class="flex">
				<ListenButton text={word.hanzi} />
				<StarButton {starred} onclick={() => toggleStar(word.id)} />
			</div>
		</div>

		<h1 class="mt-4">
			<HanziWord hanzi={word.hanzi} pinyin={word.pinyin} size="clamp(4rem, 18vw, 7rem)" />
		</h1>
		<p class="mt-4 text-3xl font-extrabold tracking-tight text-balance">{word.english}</p>

		{#if word.exampleSentences}
			<section class="mt-8 border-t border-base-300 pt-6">
				<h2 class="mb-2 font-bold">Examples</h2>
				<p class="leading-relaxed whitespace-pre-line">{word.exampleSentences}</p>
			</section>
		{/if}
	</article>

	<div class="mt-4 flex flex-wrap gap-2">
		<a href="{resolve('/practice')}?hsk={word.hskLevel}" class="btn btn-primary">
			Practice HSK {word.hskLevel}
		</a>
		<!-- eslint-disable svelte/no-navigation-without-resolve -- resolved in searchUrl() -->
		{#each new Set(word.hanzi) as character (character)}
			{#if word.hanzi.length > 1}
				<a href={searchUrl(character)} class="btn">
					Words with <span lang="zh-CN" class="hanzi text-xl">{character}</span>
				</a>
			{/if}
		{/each}
		<!-- eslint-enable svelte/no-navigation-without-resolve -->
	</div>
{:else}
	<h1 class="page-title">Find a word</h1>

	<form
		class="mt-5 flex max-w-2xl gap-2"
		onsubmit={(e) => {
			e.preventDefault();
			if (search.trim()) goto(searchUrl(search.trim()));
		}}
	>
		<label class="input input-lg flex min-w-0 flex-1 items-center gap-3">
			<Search size={20} class="shrink-0 text-base-content/60" />
			<input
				bind:this={input}
				type="search"
				bind:value={search}
				placeholder="Chinese, pinyin or English"
				aria-label="Chinese, pinyin or English"
				class="min-w-0 grow"
				autocomplete="off"
				autocorrect="off"
				autocapitalize="off"
				spellcheck="false"
			/>
		</label>
		<button class="btn btn-primary btn-lg">Search</button>
	</form>

	{#if !data.q}
		<!-- eslint-disable svelte/no-navigation-without-resolve -- resolved in searchUrl() -->
		<p class="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1">
			<span class="text-base-content/75">For example:</span>
			{#each EXAMPLES as example (example)}
				<a href={searchUrl(example)} class="underline underline-offset-4">{example}</a>
			{/each}
		</p>
		<!-- eslint-enable svelte/no-navigation-without-resolve -->

		<h2 class="mt-10 mb-3 text-2xl font-extrabold tracking-tight">Or look through a level</h2>
		<ul class="grid max-w-2xl grid-cols-2 gap-3 sm:grid-cols-3">
			{#each [1, 2, 3, 4, 5, 6] as level (level)}
				<li>
					<a
						href="{resolve('/finished')}?hsk={level}&all=1"
						class="sheet block px-5 py-4 text-xl font-bold transition-colors hover:border-base-content/50"
					>
						HSK {level}
					</a>
				</li>
			{/each}
		</ul>
	{:else if data.results.length === 0}
		<EmptyState
			title={`Nothing found for "${data.q}"`}
			text="The HSK lists do not contain it. Try fewer letters, or search in another language."
		/>
	{:else}
		<p class="mt-6 mb-3 text-base-content/75">
			{data.results.length}
			{data.results.length === 1 ? 'word' : 'words'} for "{data.q}"
		</p>
		<ul class="sheet divide-y divide-base-300 overflow-hidden">
			{#each data.results as word (word.id)}
				<WordRow {word} query={data.q}>
					<span class="flex w-12 justify-end gap-1">
						{#if word.starred}
							<Star size={18} class="fill-warning text-warning" aria-label="Starred" />
						{/if}
						{#if word.learned}
							<Check size={20} class="text-hanzi" aria-label="Learned" />
						{/if}
					</span>
				</WordRow>
			{/each}
		</ul>
	{/if}
{/if}
