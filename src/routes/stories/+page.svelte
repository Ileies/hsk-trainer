<script lang="ts">
	import { resolve } from '$app/paths';
	import StoryList from './StoryList.svelte';

	let { data } = $props();

	let doneCount = $derived(data.stories.filter((s) => s.done).length);
</script>

<svelte:head>
	<title>Stories - HSK Trainer</title>
</svelte:head>

<div class="flex flex-wrap items-start justify-between gap-4">
	<div>
		<h1 class="page-title">Stories</h1>
		<p class="mt-1 text-base-content/75">
			They start in English and turn into Chinese with every word you learn. {doneCount} of {data
				.stories.length} finished.
		</p>
	</div>
	{#if data.isAdmin}
		<a href="{resolve('/stories/write/[[id]]', {})}?library" class="btn">Add a story</a>
	{/if}
</div>

<StoryList stories={data.stories} recommendedId={data.recommendedId} />
