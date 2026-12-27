<script lang="ts">
	import type { Snippet } from 'svelte';
	import { CircleUser } from '@lucide/svelte';
	import { MAIN_PAGES, WORD_PAGES } from '#lib/pages.js';
	import Logo from '../Logo.svelte';

	interface Props {
		page: '/practice' | '/stories' | '/map';
		class?: string;
		children: Snippet;
	}

	let { page, class: className = '', children }: Props = $props();

	let active = $derived(page === '/map' ? '/search' : page);
</script>

<!-- The frame of the app around a part of it. The navigation is only a picture here. -->
<div
	class="flex flex-col overflow-hidden rounded-box bg-base-100 text-base-content shadow-2xl ring-1 ring-base-content/10 {className}"
>
	<div
		class="hidden h-14 shrink-0 items-center gap-4 border-b border-base-300 px-5 sm:flex"
		aria-hidden="true"
	>
		<Logo />
		<div class="flex h-full">
			{#each MAIN_PAGES as { path, label } (path)}
				<span
					class={[
						'flex items-center border-y-[3px] border-transparent px-2.5 text-sm font-bold',
						path === active ? 'border-b-brand' : 'text-base-content/75'
					]}>{label}</span
				>
			{/each}
		</div>
	</div>
	{#if page === '/map'}
		<div
			class="flex h-11 shrink-0 overflow-hidden border-b border-base-300 px-3 text-sm"
			aria-hidden="true"
		>
			{#each WORD_PAGES as { path, label } (path)}
				<span
					class={[
						'flex shrink-0 items-center border-y-2 border-transparent px-2.5',
						path === page ? 'border-b-brand font-bold' : 'text-base-content/75'
					]}>{label}</span
				>
			{/each}
		</div>
	{/if}

	<div class="min-h-0 flex-1">{@render children()}</div>

	<div class="flex h-14 shrink-0 border-t border-base-300 sm:hidden" aria-hidden="true">
		{#each [...MAIN_PAGES, { path: '/settings', label: 'Account', icon: CircleUser } as const] as { path, label, icon: Icon } (path)}
			<span
				class={[
					'flex flex-1 flex-col items-center justify-center border-t-[3px] text-xs',
					path === active ? 'border-brand font-bold' : 'border-transparent text-base-content/75'
				]}
			>
				<Icon size={18} />
				{label}
			</span>
		{/each}
	</div>
</div>
