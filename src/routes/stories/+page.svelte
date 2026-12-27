<script lang="ts">
	import { resolve } from '$app/paths';
	import { Check } from '@lucide/svelte';
	import LevelPicker from '#lib/components/LevelPicker.svelte';
	import MasteryBar from '#lib/components/MasteryBar.svelte';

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

	let isFiltered = $derived(level !== null || length !== null);
	let recommended = $derived(data.stories.find((s) => s.id === data.recommendedId));
	let filtered = $derived.by(() => {
		const range = LENGTHS.find((l) => l.id === length);
		return data.stories.filter(
			(s) =>
				(level === null || s.hskLevel === level) &&
				(!range || (s.characters >= range.min && s.characters < range.max)) &&
				!(hideDone && s.done) &&
				// It is already shown above the list
				(isFiltered || s.id !== recommended?.id)
		);
	});
	let doneCount = $derived(data.stories.filter((s) => s.done).length);

	type Story = (typeof data.stories)[number];

	function facts(story: Story): string {
		const minutes = Math.max(1, Math.round(story.characters / READING_SPEED));
		return [
			`HSK ${story.hskLevel}`,
			...(story.chapterCount > 1 ? [`${story.chapterCount} chapters`] : []),
			`${minutes} min`
		].join(', ');
	}

	function progress(story: Story): string {
		if (story.chaptersDone > 0 && !story.done) {
			return `${story.chaptersDone} of ${story.chapterCount} chapters finished`;
		}
		const known = `You know ${Math.round(story.known * 100)}%`;
		if (story.newWords === 0) return known;
		return `${known}, ${story.newWords} new ${story.newWords === 1 ? 'word' : 'words'}`;
	}
</script>

<svelte:head>
	<title>Stories - HSK Trainer</title>
</svelte:head>

<h1 class="page-title">Stories</h1>
<p class="mt-1 text-base-content/75">
	They start in English and turn into Chinese with every word you learn. {doneCount} of {data
		.stories.length} finished.
</p>

{#if recommended && !isFiltered}
	<a
		href={resolve('/stories/[id]', { id: recommended.id })}
		class="group mt-6 grid gap-x-10 gap-y-4 rounded-box bg-brand p-6 text-white sm:p-8 md:grid-cols-[1fr_auto] md:items-end"
	>
		<div>
			<h2 class="font-bold">
				{recommended.chaptersDone > 0 ? 'Go on reading' : 'A good next story for you'}
			</h2>
			<p lang="zh-CN" class="hanzi mt-3 text-5xl leading-tight">{recommended.title.hanzi}</p>
			<p class="mt-1 text-2xl font-extrabold">{recommended.title.english}</p>
			<p class="mt-2 max-w-xl">{recommended.description}</p>
			<p class="mt-3">{facts(recommended)}. {progress(recommended)}.</p>
		</div>
		<span
			class="btn justify-self-start border-white bg-white text-base-content btn-lg group-hover:bg-white/90"
		>
			Read
		</span>
	</a>
{/if}

<div class="mt-8 mb-4 flex flex-wrap items-center gap-x-6 gap-y-3">
	<LevelPicker value={level} onselect={(n) => (level = n)} />
	<div class="sheet flex gap-0.5 rounded-lg p-0.5" role="group" aria-label="Length">
		{#each LENGTHS as option (option.id)}
			<button
				type="button"
				class={[
					'h-9 rounded-md px-3 text-sm font-bold transition-colors',
					length === option.id
						? 'bg-primary text-primary-content'
						: 'text-base-content/75 hover:bg-base-200'
				]}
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
	<p class="py-12 text-center text-base-content/75">No story matches these filters.</p>
{:else}
	<ul class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
		{#each filtered as story (story.id)}
			<li>
				<a
					href={resolve('/stories/[id]', { id: story.id })}
					class="sheet flex h-full flex-col p-5 transition-colors hover:border-base-content/50"
				>
					<span class="flex items-start justify-between gap-3">
						<span lang="zh-CN" class="hanzi text-3xl leading-tight">{story.title.hanzi}</span>
						{#if story.done}
							<span class="flex shrink-0 items-center gap-1 text-sm font-bold text-hanzi">
								<Check size={18} /> Finished
							</span>
						{/if}
					</span>
					<span class="mt-1 text-xl leading-snug font-bold">{story.title.english}</span>
					<span class="mt-1 mb-5 text-sm text-base-content/80">{story.description}</span>
					<MasteryBar counts={story.counts} class="mt-auto h-1.5 shrink-0" />
					<span class="mt-2 flex flex-wrap justify-between gap-x-4 text-sm text-base-content/75">
						<span>{facts(story)}</span>
						<span>{progress(story)}</span>
					</span>
				</a>
			</li>
		{/each}
	</ul>
{/if}
