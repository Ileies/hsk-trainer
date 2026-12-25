<script lang="ts">
	import { X } from '@lucide/svelte';
	import { renderMarkdown } from '#lib/markdown.js';
	import type { StoryToken } from '#lib/stories.js';
	import { reportApiFailure, reportClientError } from '#lib/api.js';

	interface Props {
		storyId: string;
		chapter: number;
		sentence: number;
		/** Set when the question is about one word */
		token?: StoryToken;
		tokenIndex?: number;
		onclose: () => void;
	}

	let { storyId, chapter, sentence, token, tokenIndex, onclose }: Props = $props();

	let suggestions = $derived(
		token
			? [`Why is ${token.text} used here?`, `How else can I use ${token.text}?`]
			: ['Explain the grammar', 'Explain the word order']
	);

	let question = $state('');
	let answer = $state('');
	let failure = $state('');
	let loading = $state(false);

	async function ask(text: string) {
		if (!text.trim() || loading) return;
		question = text;
		answer = '';
		failure = '';
		loading = true;
		try {
			const res = await fetch('/api/story-question', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ storyId, chapter, sentence, token: tokenIndex, question: text })
			});
			if (res.ok) answer = (await res.json()).answer;
			else failure = await reportApiFailure('story-question', res);
		} catch (err) {
			reportClientError('story-question', err);
			failure = 'The server could not be reached';
		} finally {
			loading = false;
		}
	}
</script>

<div class="mt-2 space-y-3 rounded-box bg-base-100 p-3 text-sm shadow-sm">
	<div class="flex items-center justify-between gap-2">
		<span class="font-medium">
			{#if token}Ask about <span class="hanzi">{token.text}</span>{:else}Ask about this sentence{/if}
		</span>
		<button
			type="button"
			class="btn btn-square btn-ghost btn-xs"
			aria-label="Close"
			onclick={onclose}
		>
			<X size={14} />
		</button>
	</div>
	<div class="flex flex-wrap gap-2">
		{#each suggestions as suggestion (suggestion)}
			<button type="button" class="btn btn-xs" disabled={loading} onclick={() => ask(suggestion)}>
				{suggestion}
			</button>
		{/each}
	</div>
	<form
		class="flex gap-2"
		onsubmit={(e) => {
			e.preventDefault();
			ask(question);
		}}
	>
		<input
			bind:value={question}
			class="input input-sm flex-1"
			placeholder="Your own question"
			maxlength="500"
		/>
		<button class="btn btn-sm btn-primary" disabled={loading || !question.trim()}>
			{#if loading}<span class="loading loading-xs loading-spinner"></span>{/if}
			Ask
		</button>
	</form>
	{#if failure}
		<p class="text-error">No answer: {failure}. Try again in a moment.</p>
	{:else if answer}
		<div class="explanation-md leading-relaxed">
			<!-- eslint-disable-next-line svelte/no-at-html-tags -->
			{@html renderMarkdown(answer)}
		</div>
	{/if}
</div>
