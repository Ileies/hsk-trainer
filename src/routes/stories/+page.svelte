<script lang="ts">
	import { resolve } from '$app/paths';
	import { Check } from '@lucide/svelte';
	import MasteryBar from './MasteryBar.svelte';

	let { data } = $props();

	const LENGTHS = [
		{ id: 'short', label: 'Short', min: 0, max: 350 },
		{ id: 'medium', label: 'Medium', min: 350, max: 900 },
		{ id: 'long', label: 'Long', min: 900, max: Infinity }
	];
	/** Characters per minute for a learner who reads carefully */
	const READING_SPEED = 80;

	let level = $state<number | null>(null);
	let length = $state<string | null>(null);
	let hideDone = $state(false);

	let recommended = $derived(data.stories.find((s) => s.id === data.recommendedId));
	let filtered = $derived.by(() => {
		const range = LENGTHS.find((l) => l.id === length);
		return data.stories.filter(
			(s) =>
				(level === null || s.hskLevel === level) &&
				(!range || (s.characters >= range.min && s.characters < range.max)) &&
				!(hideDone && s.done)
		);
	});
	let doneCount = $derived(data.stories.filter((s) => s.done).length);

	type Story = (typeof data.stories)[number];

	function facts(story: Story): string {
		const minutes = Math.max(1, Math.round(story.characters / READING_SPEED));
		const chapters = story.chapterCount > 1 ? `${story.chapterCount} chapters, ` : '';
		return `${chapters}about ${minutes} min`;
	}
</script>

<svelte:head>
	<title>HSK Trainer - Stories</title>
</svelte:head>

<div class="space-y-6">
	<div>
		<h1 class="text-3xl font-bold">Stories</h1>
		<p class="mt-1 text-base-content/70">
			{doneCount} of {data.stories.length} finished. English stories that turn into Chinese with every
			word you learn.
		</p>
	</div>

	{#if recommended}
		<a
			href={resolve('/stories/[id]', { id: recommended.id })}
			class="card border border-primary/40 bg-base-100 shadow-sm transition-shadow hover:shadow-md"
		>
			<div class="card-body p-5">
				<p class="text-sm font-medium text-primary">
					{recommended.chaptersDone > 0 ? 'Continue reading' : 'Good next story for you'}
				</p>
				{@render summary(recommended)}
			</div>
		</a>
	{/if}

	<div class="flex flex-wrap items-center gap-x-6 gap-y-3">
		<div class="join" role="group" aria-label="HSK level">
			<button
				type="button"
				class="btn join-item btn-sm {level === null ? 'btn-primary' : ''}"
				aria-pressed={level === null}
				onclick={() => (level = null)}>All</button
			>
			{#each [1, 2, 3, 4, 5, 6] as n (n)}
				<button
					type="button"
					class="btn join-item btn-sm {level === n ? 'btn-primary' : ''}"
					aria-pressed={level === n}
					aria-label="HSK {n}"
					onclick={() => (level = n)}>{n}</button
				>
			{/each}
		</div>
		<div class="join" role="group" aria-label="Length">
			{#each LENGTHS as option (option.id)}
				<button
					type="button"
					class="btn join-item btn-sm {length === option.id ? 'btn-primary' : ''}"
					aria-pressed={length === option.id}
					onclick={() => (length = length === option.id ? null : option.id)}>{option.label}</button
				>
			{/each}
		</div>
		<label class="flex cursor-pointer items-center gap-2 text-sm">
			<input type="checkbox" class="checkbox checkbox-sm" bind:checked={hideDone} />
			Hide finished
		</label>
	</div>

	{#if filtered.length === 0}
		<p class="py-12 text-center text-base-content/60">No story matches these filters.</p>
	{:else}
		<div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
			{#each filtered as story (story.id)}
				<a
					href={resolve('/stories/[id]', { id: story.id })}
					class="card border border-base-200 bg-base-100 shadow-sm transition-shadow hover:border-primary/30 hover:shadow-md"
				>
					<div class="card-body p-5">{@render summary(story)}</div>
				</a>
			{/each}
		</div>
	{/if}
</div>

{#snippet summary(story: Story)}
	<div class="flex items-start justify-between gap-2">
		<div class="min-w-0">
			<h2 class="text-lg leading-tight font-bold">{story.title.english}</h2>
			<p class="mt-0.5 text-sm text-base-content/60">
				<span class="hanzi mr-1.5">{story.title.hanzi}</span>
				{story.title.pinyin}
			</p>
		</div>
		<span class="badge shrink-0 badge-ghost">HSK {story.hskLevel}</span>
	</div>
	<p class="text-sm text-base-content/80">{story.description}</p>
	<MasteryBar counts={story.counts} class="mt-auto h-1.5" />
	<p class="text-xs text-base-content/60">
		{facts(story)}, {Math.round(story.known * 100)}% known{story.newWords > 0
			? `, ${story.newWords} new ${story.newWords === 1 ? 'word' : 'words'}`
			: ''}
	</p>
	{#if story.done}
		<p class="flex items-center gap-1 text-xs font-medium text-success">
			<Check size={14} /> Finished
		</p>
	{:else if story.chaptersDone > 0}
		<progress
			class="progress progress-primary"
			value={story.chaptersDone}
			max={story.chapterCount}
			aria-label="{story.chaptersDone} of {story.chapterCount} chapters finished"
		></progress>
	{/if}
{/snippet}
