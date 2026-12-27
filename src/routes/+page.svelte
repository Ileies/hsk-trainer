<script lang="ts">
	import Dashboard from './Dashboard.svelte';
	import Landing from './Landing.svelte';

	let { data } = $props();
</script>

{#if data.dashboard}
	<Dashboard data={data.dashboard} />
{:else if data.landing}
	<Landing data={data.landing} />
{/if}
