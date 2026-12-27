<script lang="ts">
	import type { PageData } from './$types';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { Trash2 } from '@lucide/svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import { renderMarkdown } from '#lib/markdown.js';

	let { data }: { data: PageData } = $props();
</script>

<svelte:head>
	<title>Explanations - HSK Trainer</title>
</svelte:head>

<h1 class="page-title">Explanations</h1>
<p class="mt-1 mb-6 text-base-content/75">
	{data.explains.length} saved
</p>

{#if data.explains.length === 0}
	<EmptyState
		title="No explanations yet"
		text="Get a word wrong in practice and let the AI explain it. The answer is kept here."
	>
		<a href={resolve('/practice')} class="btn btn-primary">Practice</a>
	</EmptyState>
{:else}
	<ul class="sheet divide-y divide-base-300">
		{#each data.explains as item (item.id)}
			<li class="grid gap-x-10 gap-y-3 px-5 py-6 sm:px-8 md:grid-cols-[15rem_1fr_auto]">
				<div>
					<a
						href="{resolve('/search')}?id={item.vocabularyId}"
						lang="zh-CN"
						class="hanzi text-4xl leading-tight underline-offset-8 hover:underline">{item.hanzi}</a
					>
					<p class="font-medium text-pinyin">{item.pinyin}</p>
					<p class="text-sm text-base-content/80">{item.english}</p>
					{#if item.userAnswer}
						<p class="mt-2 text-sm text-base-content/75">
							You typed <span class="text-base-content line-through decoration-brand"
								>{item.userAnswer}</span
							>
						</p>
					{/if}
				</div>
				<div class="max-w-prose min-w-0">
					<div class="explanation-md">
						<!-- eslint-disable-next-line svelte/no-at-html-tags -->
						{@html renderMarkdown(item.explanation)}
					</div>
					<p class="mt-3 text-sm text-base-content/70">
						{new Date(item.createdAt).toLocaleDateString('en', { dateStyle: 'medium' })}
					</p>
				</div>
				<form method="POST" action="?/delete" use:enhance class="justify-self-end">
					<input type="hidden" name="id" value={item.id} />
					<button
						class="btn btn-square btn-ghost btn-sm"
						aria-label="Remove the explanation of {item.hanzi}"
						title="Remove"
					>
						<Trash2 size={18} />
					</button>
				</form>
			</li>
		{/each}
	</ul>
{/if}
