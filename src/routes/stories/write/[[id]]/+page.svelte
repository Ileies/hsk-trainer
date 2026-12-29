<script lang="ts">
	import Writer from './Writer.svelte';

	let { data } = $props();
</script>

{#key data.draft?.id}
	<Writer {data} />
{/key}
