<script lang="ts">
	import { resolve } from '$app/paths';
	import { Check } from '@lucide/svelte';
	import HanziWord from '#lib/components/HanziWord.svelte';
	import MasteryBar from '#lib/components/MasteryBar.svelte';
	import WordRow from '#lib/components/WordRow.svelte';
	import { MASTERY_STYLE } from '#lib/mastery.js';
	import type { PageData } from './$types';

	let { data }: { data: NonNullable<PageData['dashboard']> } = $props();

	let total = $derived(data.levels.reduce((sum, level) => sum + level.total, 0));
	let learned = $derived(data.levels.reduce((sum, level) => sum + level.learned, 0));
	let current = $derived(data.levels.find(({ level }) => level === data.currentLevel));

	const NUMERALS = [
		['一', 'yī'],
		['二', 'èr'],
		['三', 'sān'],
		['四', 'sì'],
		['五', 'wǔ'],
		['六', 'liù']
	];
	const format = (n: number) => n.toLocaleString('en');
	let badge = $derived(current ? NUMERALS[current.level - 1] : ['好', 'hǎo']);
</script>

<svelte:head><title>Home - HSK Trainer</title></svelte:head>

{#if data.levels.length === 0}
	<div class="mx-auto max-w-md py-16 text-center">
		<h1 class="page-title">No vocabulary loaded yet</h1>
		<p class="mt-2 text-base-content/80">Load the HSK word lists into the database first:</p>
		<code class="sheet mt-4 block px-4 py-3 font-mono text-sm">
			bun run db:push && bun run db:seed
		</code>
	</div>
{:else}
	<h1 class="sr-only">Home</h1>

	<div class="grid gap-4 lg:grid-cols-5">
		<section
			class="flex items-center justify-between gap-8 rounded-box bg-brand p-6 text-white sm:p-8 lg:col-span-3"
		>
			<div class="flex h-full flex-1 flex-col">
				{#if current}
					<h2 class="text-4xl font-extrabold tracking-tight">
						{current.learned > 0 ? 'Go on with' : 'Start with'} HSK {current.level}
					</h2>
					<p class="mt-2 text-lg">
						{#if current.learned > 0}
							{format(current.total - current.learned)} of {format(current.total)} words are still open.
						{:else}
							{format(current.total)} words. You see the meaning and type the pinyin.
						{/if}
						{#if data.learnedThisWeek > 0}
							You learned {format(data.learnedThisWeek)}
							{data.learnedThisWeek === 1 ? 'word' : 'words'} in the last seven days.
						{/if}
					</p>
					<div class="mt-auto flex flex-wrap gap-3 pt-8">
						<a
							href="{resolve('/practice')}?hsk={current.level}"
							class="btn border-white bg-white text-base-content btn-lg hover:bg-white/90"
						>
							Practice HSK {current.level}
						</a>
						<a
							href="{resolve('/practice')}?hsk=all"
							class="btn border-white/60 text-white btn-ghost btn-lg hover:bg-white/15"
						>
							All levels mixed
						</a>
					</div>
				{:else}
					<h2 class="text-4xl font-extrabold tracking-tight">You know every word</h2>
					<p class="mt-2 text-lg">All {format(total)} of them. Now read the stories.</p>
				{/if}
			</div>
			<!-- The number of the level -->
			<div
				class="hidden size-44 shrink-0 place-items-center rounded-box bg-base-100 text-base-content sm:grid"
				aria-hidden="true"
			>
				<HanziWord hanzi={badge[0]} pinyin={badge[1]} size="6.5rem" />
			</div>
		</section>

		{#if data.story}
			{@const { story } = data}
			<a
				href={resolve('/stories/[id]', { id: story.id })}
				class="sheet group flex flex-col p-6 transition-colors hover:border-base-content/40 sm:p-8 lg:col-span-2"
			>
				<h2 class="font-bold text-base-content/75">
					{story.chaptersDone > 0 ? 'Go on reading' : 'A good next story'}
				</h2>
				<p lang="zh-CN" class="hanzi mt-3 text-4xl leading-tight">{story.title.hanzi}</p>
				<p class="mt-1 text-xl font-bold group-hover:underline">{story.title.english}</p>
				<p class="mt-2 text-sm text-base-content/80">{story.description}</p>
				<div class="mt-auto pt-6">
					<MasteryBar counts={story.counts} />
					<p class="mt-2 text-sm text-base-content/75">
						HSK {story.hskLevel}, you know {Math.round(story.known * 100)}% of the words
					</p>
				</div>
			</a>
		{/if}
	</div>

	<section class="mt-10">
		<div class="mb-3 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
			<h2 class="text-2xl font-extrabold tracking-tight">
				{format(learned)} of {format(total)} words learned
			</h2>
			<p class="flex gap-4 text-sm text-base-content/80">
				<span class="flex items-center gap-1.5">
					<span class="size-2.5 rounded-full {MASTERY_STYLE.pinyin.fill}"></span> Pinyin
				</span>
				<span class="flex items-center gap-1.5">
					<span class="size-2.5 rounded-full {MASTERY_STYLE.hanzi.fill}"></span> Characters too
				</span>
			</p>
		</div>

		<ul class="sheet divide-y divide-base-300">
			{#each data.levels as { level, total, learned, counts } (level)}
				<li
					class="grid min-h-14 grid-cols-[1fr_auto_auto] items-center gap-x-6 gap-y-2 px-4 py-3 sm:grid-cols-[4.5rem_1fr_9rem_auto] sm:px-6"
				>
					<span class="font-bold">HSK {level}</span>
					<MasteryBar
						{counts}
						newAs="track"
						class="order-last col-span-3 h-2.5 sm:order-none sm:col-span-1"
					/>
					<a
						href="{resolve('/finished')}?hsk={level}"
						class="text-right text-sm text-base-content/80 underline-offset-4 hover:underline"
						aria-label="{learned} of {total} words of HSK {level} learned, show them"
					>
						{format(learned)} of {format(total)}
					</a>
					<span class="text-right sm:w-28">
						{#if learned < total}
							<a
								href="{resolve('/practice')}?hsk={level}"
								class="btn btn-sm"
								aria-label="Practice HSK {level}">Practice</a
							>
						{:else}
							<span class="inline-flex items-center gap-1 text-sm font-bold text-hanzi">
								<Check size={16} /> Complete
							</span>
						{/if}
					</span>
				</li>
			{/each}
		</ul>
	</section>

	{#if data.hardWords.length > 0}
		<section class="mt-10">
			<h2 class="text-2xl font-extrabold tracking-tight">Words that do not stick yet</h2>
			<p class="mb-3 text-base-content/80">Look at them once more before you practice.</p>
			<ul class="sheet divide-y divide-base-300 overflow-hidden">
				{#each data.hardWords as word (word.id)}
					<WordRow {word} note="{word.mistakeCount} mistakes" />
				{/each}
			</ul>
		</section>
	{:else if learned === 0}
		<section class="sheet mt-10 flex flex-col items-center gap-6 p-6 sm:flex-row sm:p-8">
			<HanziWord hanzi="加油" pinyin="jiā yóu" size="4.5rem" class="shrink-0" />
			<div>
				<h2 class="text-xl font-bold">Add oil!</h2>
				<p class="text-base-content/80">
					That is how you say "go for it". Type pinyin without tone marks, and ü as u or v. If you
					do not know a word, let the app show it: it comes back later.
				</p>
			</div>
		</section>
	{/if}
{/if}
