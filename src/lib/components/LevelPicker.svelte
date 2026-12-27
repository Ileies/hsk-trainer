<script lang="ts">
	interface Props {
		value: number | null;
		/** Offers all levels together, as null */
		all?: boolean;
		/** Either links or buttons */
		href?: (level: number | null) => string;
		onselect?: (level: number | null) => void;
	}

	let { value, all = true, href, onselect }: Props = $props();

	const LEVELS = [1, 2, 3, 4, 5, 6];
	let options = $derived<(number | null)[]>(all ? [null, ...LEVELS] : LEVELS);

	const look = (active: boolean) => [
		'grid h-9 min-w-9 place-items-center rounded-md px-2.5 text-sm font-bold transition-colors',
		active ? 'bg-primary text-primary-content' : 'text-base-content/75 hover:bg-base-200'
	];
	const name = (level: number | null) => (level === null ? 'All levels' : `HSK ${level}`);
</script>

<div class="flex items-center gap-2" role="group" aria-label="HSK level">
	<span class="text-sm font-bold text-base-content/75" aria-hidden="true">HSK</span>
	<div class="sheet flex gap-0.5 rounded-lg p-0.5">
		{#each options as level (level)}
			{#if href}
				<!-- eslint-disable svelte/no-navigation-without-resolve -- the caller resolves it -->
				<a
					href={href(level)}
					class={look(level === value)}
					aria-label={name(level)}
					aria-current={level === value ? 'true' : undefined}>{level ?? 'All'}</a
				>
				<!-- eslint-enable svelte/no-navigation-without-resolve -->
			{:else}
				<button
					type="button"
					class={look(level === value)}
					aria-label={name(level)}
					aria-pressed={level === value}
					onclick={() => onselect?.(level)}>{level ?? 'All'}</button
				>
			{/if}
		{/each}
	</div>
</div>
