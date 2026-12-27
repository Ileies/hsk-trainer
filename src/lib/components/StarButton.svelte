<script lang="ts">
	import { Star } from '@lucide/svelte';

	let { starred, onclick }: { starred: boolean; onclick: () => void } = $props();
</script>

<button
	type="button"
	class="btn btn-square btn-ghost btn-sm"
	aria-pressed={starred}
	aria-label={starred ? 'Remove star' : 'Star this word'}
	title={starred ? 'Remove star' : 'Star this word'}
	{onclick}
>
	<Star size={20} class={starred ? 'fill-warning text-warning' : 'text-base-content/60'} />
</button>
