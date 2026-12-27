<script lang="ts">
	import Dashboard from './Dashboard.svelte';

	let { data } = $props();
</script>

<Dashboard data={data.dashboard} />
