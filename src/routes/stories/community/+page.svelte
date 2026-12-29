<script lang="ts">
	import { resolve } from '$app/paths';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import StoryList from '../StoryList.svelte';

	let { data } = $props();
</script>

<svelte:head>
	<title>Community stories - HSK Trainer</title>
</svelte:head>

<div class="flex flex-wrap items-start justify-between gap-4">
	<div>
		<h1 class="page-title">Community stories</h1>
		<p class="mt-1 text-base-content/75">Written by people who use this app. Newest first.</p>
	</div>
	{#if data.stories.length > 0}
		<a href={resolve('/stories/write/[[id]]', {})} class="btn btn-primary">Write a story</a>
	{/if}
</div>

{#if data.stories.length > 0}
	<StoryList stories={data.stories} />
{:else}
	<EmptyState title="No stories yet" text="Write the first one.">
		<a href={resolve('/stories/write/[[id]]', {})} class="btn btn-primary">Write a story</a>
	</EmptyState>
{/if}
