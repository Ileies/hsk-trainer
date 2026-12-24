<script lang="ts">
	import Chapter from './Chapter.svelte';

	let { data } = $props();
</script>

<svelte:head>
	<title>HSK Trainer - {data.story.title.english}</title>
</svelte:head>

<!-- Every chapter starts fresh: open cards, answers and playback belong to one chapter. -->
{#key `${data.story.id}/${data.current}`}
	<Chapter {data} />
{/key}
