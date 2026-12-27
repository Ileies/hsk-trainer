<script lang="ts">
	import { LoaderCircle } from '@lucide/svelte';

	interface Props {
		value: string;
		/** The answer is being checked */
		busy?: boolean;
		/** Id of the element with the English meaning */
		promptId: string;
	}

	let { value = $bindable(), busy = false, promptId }: Props = $props();

	let input: HTMLInputElement | undefined = $state();

	export function focus() {
		input?.focus({ preventScroll: true });
	}
</script>

<!-- Belongs into a form -->
<div class="flex gap-2">
	<input
		bind:this={input}
		bind:value
		name="answer"
		type="text"
		placeholder="Type the pinyin"
		aria-label="Pinyin without tone marks"
		aria-describedby={promptId}
		class="input input-lg min-w-0 flex-1"
		autocomplete="off"
		autocorrect="off"
		autocapitalize="off"
		spellcheck="false"
		readonly={busy}
	/>
	<button class="btn w-24 btn-primary btn-lg" disabled={!value.trim() || busy}>
		{#if busy}
			<LoaderCircle size={22} class="animate-spin" aria-label="Checking" />
		{:else}
			Check
		{/if}
	</button>
</div>
