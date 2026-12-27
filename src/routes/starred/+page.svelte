<script lang="ts">
	import type { PageData } from './$types';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { Star } from '@lucide/svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import WordRow from '#lib/components/WordRow.svelte';

	let { data }: { data: PageData } = $props();
</script>

<svelte:head>
	<title>Starred words - HSK Trainer</title>
</svelte:head>

<h1 class="page-title">Starred words</h1>
<p class="mt-1 mb-6 text-base-content/75">
	{data.words.length}
	{data.words.length === 1 ? 'word' : 'words'}
</p>

{#if data.words.length === 0}
	<EmptyState
		title="No starred words yet"
		text="Click the star on a card in practice, or on the page of a word, to collect it here."
	>
		<a href={resolve('/practice')} class="btn btn-primary">Practice</a>
		<a href={resolve('/search')} class="btn">Find a word</a>
	</EmptyState>
{:else}
	<ul class="sheet divide-y divide-base-300 overflow-hidden">
		{#each data.words as word (word.id)}
			<WordRow {word} note={word.learned ? 'learned' : undefined}>
				<form method="POST" action="?/unstar" use:enhance>
					<input type="hidden" name="wordId" value={word.id} />
					<button
						class="btn btn-square btn-ghost btn-sm"
						aria-label="Remove the star from {word.hanzi}"
						title="Remove star"
					>
						<Star size={20} class="fill-warning text-warning" />
					</button>
				</form>
			</WordRow>
		{/each}
	</ul>
{/if}
