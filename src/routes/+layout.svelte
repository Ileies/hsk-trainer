<script lang="ts">
	import './layout.css';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { CircleUser } from '@lucide/svelte';
	import Logo from '#lib/components/Logo.svelte';
	import WordSearch from '#lib/components/WordSearch.svelte';
	import MapCanvas from '#lib/MapCanvas.svelte';
	import { MAIN_PAGES, STORY_PAGES, WORD_PAGES } from '#lib/pages.js';

	let { children, data } = $props();

	let pathname = $derived(page.url.pathname);
	let isMap = $derived(pathname === '/map');
	let isWordPage = $derived(WORD_PAGES.some(({ path }) => pathname === path));
	/** The second row of the navigation */
	let tabs = $derived.by(() => {
		if (isWordPage) return { label: 'Words', pages: WORD_PAGES };
		const isStoryPage = STORY_PAGES.some(({ path }) => pathname === path);
		return isStoryPage ? { label: 'Stories', pages: STORY_PAGES } : null;
	});
	let search: WordSearch | undefined = $state();

	function isActive(path: (typeof MAIN_PAGES)[number]['path']): boolean {
		if (path === '/search') return isWordPage;
		return path === '/' ? pathname === '/' : pathname.startsWith(path);
	}

	function onkeydown(e: KeyboardEvent) {
		if (!search || e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
		if ((e.target as HTMLElement).closest('input, textarea, select, [contenteditable]')) return;
		e.preventDefault();
		search.focus();
	}
</script>

<!-- Does nothing without the search, so for visitors -->
<svelte:window {onkeydown} />

{#if !data.user}
	<!-- Start page and login bring their own frame -->
	{@render children()}
{:else}
	<div class={isMap ? 'flex h-dvh flex-col pb-16 md:pb-0' : 'min-h-dvh pb-16 md:pb-0'}>
		<header class="sticky top-0 z-40 hidden border-b border-base-300 bg-base-100 md:block">
			<div class="mx-auto flex h-16 max-w-6xl items-center gap-4 px-6 lg:gap-8">
				<a href={resolve('/')} class="shrink-0"><Logo /></a>
				<nav class="flex h-full" aria-label="Main">
					{#each MAIN_PAGES as { path, label } (path)}
						<a
							href={resolve(path)}
							class={[
								'flex items-center border-y-[3px] border-transparent px-3 font-bold transition-colors lg:px-4',
								isActive(path) ? 'border-b-brand' : 'text-base-content/75 hover:text-base-content'
							]}
							aria-current={isActive(path) ? 'page' : undefined}>{label}</a
						>
					{/each}
				</nav>
				<WordSearch
					bind:this={search}
					placeholder="Find a word"
					class="ml-auto w-full max-w-64"
					onselect={(word, q) =>
						goto(
							`${resolve('/search')}?${new URLSearchParams(q ? { id: `${word.id}`, q } : { id: `${word.id}` })}`
						)}
					onsubmit={(q) => goto(`${resolve('/search')}?q=${encodeURIComponent(q)}`)}
				/>
				<a
					href={resolve('/settings')}
					class="btn btn-circle btn-ghost {pathname === '/settings' ? 'btn-active' : ''}"
					aria-label="Account and settings"
					title="Account and settings"
					aria-current={pathname === '/settings' ? 'page' : undefined}
				>
					<CircleUser size={24} />
				</a>
			</div>
		</header>

		{#if tabs}
			<nav
				class="shrink-0 overflow-x-auto border-b border-base-300 bg-base-100"
				aria-label={tabs.label}
			>
				<div class="mx-auto flex h-12 max-w-6xl px-2 md:px-3">
					{#each tabs.pages as { path, label } (path)}
						<a
							href={resolve(path)}
							class={[
								'flex shrink-0 items-center border-y-2 border-transparent px-3 text-sm transition-colors',
								pathname === path
									? 'border-b-brand font-bold'
									: 'text-base-content/75 hover:text-base-content'
							]}
							aria-current={pathname === path ? 'page' : undefined}>{label}</a
						>
					{/each}
				</div>
			</nav>
		{/if}

		<!-- Always mounted, so that the map keeps its position while other pages are open -->
		<div class={isMap ? 'min-h-0 flex-1' : 'hidden'}>
			<MapCanvas words={data.words} />
		</div>

		{#if isMap}
			{@render children()}
		{:else}
			<main class="mx-auto max-w-6xl px-4 py-6 md:px-6 md:py-10">
				{@render children()}
			</main>
		{/if}
	</div>

	<nav
		class="fixed inset-x-0 bottom-0 z-40 flex h-16 border-t border-base-300 bg-base-100 md:hidden"
		aria-label="Main"
	>
		{#each [...MAIN_PAGES, { path: '/settings', label: 'Account', icon: CircleUser } as const] as { path, label, icon: Icon } (path)}
			{@const active = path === '/settings' ? pathname === path : isActive(path)}
			<a
				href={resolve(path)}
				class={[
					'flex flex-1 flex-col items-center justify-center border-t-[3px] text-xs transition-colors',
					active ? 'border-brand font-bold' : 'border-transparent text-base-content/75'
				]}
				aria-current={active ? 'page' : undefined}
			>
				<Icon size={22} />
				{label}
			</a>
		{/each}
	</nav>
{/if}
