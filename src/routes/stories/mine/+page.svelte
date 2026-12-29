<script lang="ts">
	import { resolve } from '$app/paths';
	import EmptyState from '#lib/components/EmptyState.svelte';

	let { data } = $props();
</script>

<svelte:head>
	<title>Your stories - HSK Trainer</title>
</svelte:head>

<div class="flex flex-wrap items-start justify-between gap-4">
	<h1 class="page-title">Your stories</h1>
	{#if data.own.length > 0}
		<a href={resolve('/stories/write/[[id]]', {})} class="btn btn-primary">Write a story</a>
	{/if}
</div>

{#if data.own.length > 0}
	<ul class="sheet mt-6 divide-y divide-base-300">
		{#each data.own as story (story.id)}
			{@const canEdit = data.isAdmin || !story.official}
			<li class="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 p-5">
				<div class="min-w-0">
					<p lang="zh-CN" class="hanzi text-2xl leading-tight">{story.hanzi}</p>
					<p class="font-bold">{story.english || 'Without a title'}</p>
					<p class="text-sm text-base-content/75">
						HSK {story.hskLevel},
						{#if !story.isPublished}
							draft, only you can see it
						{:else if story.official}
							published in the library
						{:else}
							published in the community
						{/if}
					</p>
				</div>
				<div class="flex gap-2">
					{#if story.isPublished}
						<a href={resolve('/stories/[id]', { id: story.id })} class="btn">Read</a>
					{/if}
					{#if canEdit}
						<a href={resolve('/stories/write/[[id]]', { id: story.id })} class="btn">Edit</a>
					{/if}
				</div>
			</li>
		{/each}
	</ul>
{:else}
	<EmptyState
		title="No stories yet"
		text="Write in Chinese and add a translation. Everybody here can read it once you publish it."
	>
		<a href={resolve('/stories/write/[[id]]', {})} class="btn btn-primary">Write a story</a>
	</EmptyState>
{/if}
