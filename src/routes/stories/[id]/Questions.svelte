<script lang="ts">
	import type { StoryQuestion } from '#lib/stories.js';

	let { questions }: { questions: StoryQuestion[] } = $props();

	let picked = $state<Record<number, number>>({});
</script>

<ol class="space-y-6">
	{#each questions as q, i (i)}
		{@const answered = i in picked}
		<li>
			<p class="mb-2 text-lg font-bold">{q.question}</p>
			<div class="flex flex-col gap-2">
				{#each q.options as option, o (o)}
					<button
						type="button"
						class={[
							'btn h-auto justify-start py-2.5 text-left font-normal',
							answered && o === q.answer
								? 'btn-success'
								: picked[i] === o
									? 'btn-error'
									: 'border-base-300 bg-base-100',
							answered && 'pointer-events-none'
						]}
						aria-disabled={answered}
						onclick={() => {
							if (!answered) picked[i] = o;
						}}
					>
						{option}
					</button>
				{/each}
			</div>
			{#if answered}
				<p class="mt-2 text-base-content/80" role="status">
					{picked[i] === q.answer ? 'Correct.' : 'Not quite. The right answer is marked in green.'}
				</p>
			{/if}
		</li>
	{/each}
</ol>
