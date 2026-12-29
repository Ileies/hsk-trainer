<script lang="ts">
	import { Plus, Trash2 } from '@lucide/svelte';
	import type { Problem } from '#lib/stories/check.js';
	import type { StoryQuestion } from '#lib/stories.js';

	interface Props {
		questions: StoryQuestion[];
		problems: Problem[];
	}

	let { questions = $bindable(), problems }: Props = $props();

	const OPTIONS = 3;
	const id = $props.id();

	/** The reader shows the answers in this order, so the right one must not always be the first */
	function add() {
		const answer = Math.floor(Math.random() * OPTIONS);
		questions.push({ question: '', options: Array<string>(OPTIONS).fill(''), answer });
	}
</script>

<div class="space-y-6">
	{#each questions as question, q (question)}
		<fieldset class="space-y-2">
			<legend class="sr-only">Question {q + 1}</legend>
			<div class="flex gap-2">
				<input
					class="input flex-1 font-bold"
					placeholder="A question about the plot"
					aria-label="Question {q + 1}"
					maxlength="300"
					bind:value={question.question}
				/>
				<button
					type="button"
					class="btn btn-square btn-ghost"
					aria-label="Delete question {q + 1}"
					onclick={() => questions.splice(q, 1)}
				>
					<Trash2 size={18} />
				</button>
			</div>
			{#each question.options.keys() as o (o)}
				<div class="flex items-center gap-3 pl-1">
					<input
						type="radio"
						class="radio radio-sm"
						name="{id}-{q}"
						aria-label="Answer {o + 1} is right"
						checked={question.answer === o}
						onchange={() => (question.answer = o)}
					/>
					<input
						class="input input-sm flex-1"
						placeholder={question.answer === o ? 'The right answer' : 'A wrong answer'}
						aria-label="Answer {o + 1}"
						maxlength="300"
						bind:value={question.options[o]}
					/>
				</div>
			{/each}
		</fieldset>
	{/each}

	{#if questions.length > 0 && problems.length > 0}
		<ul class="text-sm text-error">
			{#each problems as { text }, i (i)}<li>{text}.</li>{/each}
		</ul>
	{/if}

	<button type="button" class="btn btn-sm" onclick={add}>
		<Plus size={16} /> Add a question
	</button>
</div>
