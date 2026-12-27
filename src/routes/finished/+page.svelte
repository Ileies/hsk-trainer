<script lang="ts">
	import type { PageData } from './$types';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { Check, RotateCcw } from '@lucide/svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import LevelPicker from '#lib/components/LevelPicker.svelte';
	import WordRow from '#lib/components/WordRow.svelte';

	let { data }: { data: PageData } = $props();

	const level = $derived(data.hskLevel ? `HSK ${data.hskLevel}` : null);
	const title = $derived(`${data.showAll ? 'All' : 'Learned'} words${level ? ` of ${level}` : ''}`);

	function url(hsk: number | null, all: boolean) {
		const params = [hsk && `hsk=${hsk}`, all && 'all=1'].filter(Boolean).join('&');
		return `${resolve('/finished')}${params ? `?${params}` : ''}`;
	}
</script>

<svelte:head>
	<title>{title} - HSK Trainer</title>
</svelte:head>

<div class="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
	<div>
		<h1 class="page-title">{title}</h1>
		<p class="mt-1 text-base-content/75">
			{data.words.length.toLocaleString('en')}
			{data.words.length === 1 ? 'word' : 'words'}
		</p>
	</div>
	<div class="flex flex-wrap items-center gap-x-6 gap-y-3">
		<!-- All words of all levels would be too many for one page -->
		<LevelPicker value={data.hskLevel} all={!data.showAll} href={(hsk) => url(hsk, data.showAll)} />
		<div class="sheet flex gap-0.5 rounded-lg p-0.5 text-sm font-bold">
			{#each [false, true] as all (all)}
				<!-- eslint-disable svelte/no-navigation-without-resolve -- resolved in url() -->
				<a
					href={url(data.hskLevel, all)}
					class={[
						'grid h-9 place-items-center rounded-md px-3 transition-colors',
						data.showAll === all
							? 'bg-primary text-primary-content'
							: 'text-base-content/75 hover:bg-base-200'
					]}
					aria-current={data.showAll === all ? 'true' : undefined}>{all ? 'All' : 'Learned'}</a
				>
				<!-- eslint-enable svelte/no-navigation-without-resolve -->
			{/each}
		</div>
	</div>
</div>

{#if data.words.length === 0}
	<EmptyState
		title="No learned words yet"
		text="Every word you answer correctly in practice or in a story appears here."
	>
		<a href="{resolve('/practice')}?hsk={data.hskLevel ?? 'all'}" class="btn btn-primary"
			>Practice {level ?? 'now'}</a
		>
	</EmptyState>
{:else}
	<ul class="sheet divide-y divide-base-300 overflow-hidden">
		{#each data.words as word (word.id)}
			<WordRow {word}>
				{#if word.learned}
					{#if data.showAll}
						<Check size={20} class="ml-2 text-hanzi" aria-label="Learned" />
					{/if}
					<form method="POST" action="?/unlearn" use:enhance>
						<input type="hidden" name="wordId" value={word.id} />
						<button
							class="btn btn-square btn-ghost btn-sm"
							aria-label="Learn {word.hanzi} again"
							title="Learn again"
						>
							<RotateCcw size={18} />
						</button>
					</form>
				{:else}
					<!-- Keeps the levels aligned -->
					<span class="w-15 shrink-0"></span>
				{/if}
			</WordRow>
		{/each}
	</ul>
{/if}
