<!-- One sentence or title that is being written: text, translation, words and links. -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { Sparkles } from '@lucide/svelte';
	import type { Problem } from '#lib/stories/check.js';
	import {
		englishParts,
		plainChinese,
		plainEnglish,
		readWords,
		setChinese,
		setEnglish,
		splitSentences,
		toggleLink
	} from '#lib/stories/edit.js';
	import type { StoryLine } from '#lib/stories/format.js';
	import { resolveWord, wordText } from '#lib/stories/markup.js';
	import WordForm from './WordForm.svelte';
	import { getWriter } from './writer.js';

	interface Props {
		line: StoryLine;
		problems: Problem[];
		/** Titles have no links */
		isTitle?: boolean;
		onchange: (line: StoryLine) => void;
		/** Null when there is no AI on this server */
		onannotate: (() => Promise<void>) | null;
		/** Enter in the translation */
		onnext?: () => void;
		/** Several sentences or paragraphs were pasted into the empty Chinese field */
		onpastetext?: (paragraphs: string[][]) => void;
		/** Several lines were pasted into the translation */
		onpastetranslations?: (translations: string[]) => void;
	}

	let {
		line,
		problems,
		isTitle = false,
		onchange,
		onannotate,
		onnext,
		onpastetext,
		onpastetranslations
	}: Props = $props();

	const writer = getWriter();
	const id = $props.id();

	let chinese: HTMLTextAreaElement;
	let english: HTMLTextAreaElement;
	// What the author types stays as it is until the field is left, so the cursor does not jump
	let chineseText = $state('');
	let englishText = $state('');
	$effect(() => {
		const text = plainChinese(line.zh);
		if (document.activeElement !== chinese) chineseText = text;
	});
	$effect(() => {
		const text = plainEnglish(line.en);
		if (document.activeElement !== english) englishText = text;
	});

	onMount(() => chinese.focus());

	/** Position of the word whose form is open */
	let selected = $state<number | null>(null);
	let isAnnotating = $state(false);

	let words = $derived(
		readWords(line.zh).map((word) => {
			try {
				return { ...resolveWord(word, writer.vocab, writer.lexicon), isUnknown: false };
			} catch {
				return { ...word, text: wordText(word.raw), pinyin: '?', gloss: '', isUnknown: true };
			}
		})
	);
	let parts = $derived(isTitle ? [] : englishParts(line));
	let linked = $derived(new Set(parts.flatMap(({ tokens }) => tokens)));

	function typeChinese() {
		onchange(setChinese(line, chineseText, writer.isKnown));
		selected = null;
	}

	function clickEnglish(part: number) {
		if (selected === null) selected = parts[part].tokens[0] ?? null;
		else onchange(toggleLink(line, part, selected));
	}

	async function annotate() {
		isAnnotating = true;
		selected = null;
		await onannotate?.();
		isAnnotating = false;
	}
</script>

<div class="space-y-4">
	<!-- The fields grow with the text. Browsers that cannot do that show two rows. -->
	<div>
		<label class="mb-1 block text-sm font-bold" for="{id}-zh">Chinese</label>
		<textarea
			bind:this={chinese}
			bind:value={chineseText}
			id="{id}-zh"
			lang="zh-CN"
			rows="2"
			maxlength="300"
			class="textarea hanzi field-sizing-content min-h-0 w-full resize-none text-2xl!"
			oninput={(e) => {
				// The letters typed into an input method are not the text yet
				if (!(e as unknown as InputEvent).isComposing) typeChinese();
			}}
			oncompositionend={typeChinese}
			onblur={() => (chineseText = plainChinese(line.zh))}
			onkeydown={(e) => {
				if (e.key !== 'Enter' || e.isComposing) return;
				e.preventDefault();
				english.focus();
			}}
			onpaste={(e) => {
				const paragraphs = splitSentences(e.clipboardData?.getData('text') ?? '');
				if (!onpastetext || paragraphs.flat().length < 2 || line.zh) return;
				e.preventDefault();
				onpastetext(paragraphs);
				chineseText = plainChinese(line.zh);
			}}
		></textarea>
	</div>
	<div>
		<label class="mb-1 block text-sm font-bold" for="{id}-en">English</label>
		<textarea
			bind:this={english}
			bind:value={englishText}
			id="{id}-en"
			rows="2"
			maxlength="600"
			class="textarea field-sizing-content min-h-0 w-full resize-none text-lg!"
			oninput={() => onchange(setEnglish(line, englishText))}
			onblur={() => (englishText = plainEnglish(line.en))}
			onkeydown={(e) => {
				if (e.key !== 'Enter' || e.isComposing) return;
				e.preventDefault();
				onnext?.();
			}}
			onpaste={(e) => {
				const lines = (e.clipboardData?.getData('text') ?? '')
					.split(/\n+/)
					.map((text) => text.trim())
					.filter(Boolean);
				if (!onpastetranslations || lines.length < 2) return;
				e.preventDefault();
				onpastetranslations(lines);
				englishText = plainEnglish(line.en);
			}}
		></textarea>
	</div>

	{#if words.length > 0}
		<div class="space-y-3">
			<div class="flex flex-wrap items-center justify-between gap-2">
				<p class="text-sm text-base-content/80">
					{#if isTitle || parts.length === 0}
						Click a word to change its meaning.
					{:else if selected === null}
						Click a Chinese word, then the English words that mean the same.
					{:else}
						Which English words mean <span lang="zh-CN" class="hanzi">{words[selected]?.text}</span
						>?
					{/if}
				</p>
				{#if onannotate}
					<button type="button" class="btn btn-sm" disabled={isAnnotating} onclick={annotate}>
						{#if isAnnotating}
							<span class="loading loading-xs loading-spinner"></span>
						{:else}
							<Sparkles size={14} />
						{/if}
						{isTitle ? 'Find the words with AI' : 'Link with AI'}
					</button>
				{/if}
			</div>

			<div class="flex flex-wrap items-end gap-1.5" role="group" aria-label="Chinese words">
				{#each words as word, i (i)}
					{#if word.before}<span class="hanzi text-2xl">{word.before}</span>{/if}
					<button
						type="button"
						class={[
							'flex flex-col items-center rounded-lg border px-2 py-1 transition-colors',
							selected === i ? 'bg-warning/40' : 'hover:bg-base-200',
							word.isUnknown
								? 'border-brand'
								: isTitle || linked.has(i)
									? 'border-base-content/50'
									: 'border-dashed border-base-content/40'
						]}
						aria-pressed={selected === i}
						onclick={() => (selected = selected === i ? null : i)}
					>
						<span class="text-xs text-pinyin">{word.pinyin}</span>
						<span lang="zh-CN" class="hanzi text-2xl leading-tight">{word.text}</span>
						<span class="max-w-28 text-center text-xs leading-tight text-base-content/75">
							{word.isUnknown ? 'unknown' : word.gloss || 'name'}
						</span>
					</button>
					{#if word.after}<span class="hanzi text-2xl">{word.after}</span>{/if}
				{/each}
			</div>

			{#if parts.length > 0}
				<!-- No line breaks between the pieces: whitespace would show up as gaps. -->
				<p class="text-lg leading-loose" role="group" aria-label="English words">
					{#each parts as { text, isWord, tokens }, i (i)}{#if isWord}<button
								type="button"
								class={[
									'cursor-pointer rounded px-0.5 underline-offset-4 transition-colors hover:bg-base-300',
									tokens.length > 0 && 'font-bold underline',
									selected !== null && tokens.includes(selected) && 'bg-warning/40'
								]}
								aria-pressed={selected !== null && tokens.includes(selected)}
								onclick={() => clickEnglish(i)}>{text}</button
							>{:else}<span
								class={selected !== null && tokens.includes(selected) ? 'bg-warning/40' : ''}
								>{text}</span
							>{/if}{/each}
				</p>
			{/if}

			{#if selected !== null && words[selected]}
				{#key selected}
					<WordForm {line} index={selected} {onchange} />
				{/key}
			{/if}
		</div>
	{/if}

	{#if problems.length > 0 && (line.zh || line.en)}
		<ul class="space-y-0.5 text-sm">
			{#each problems as { level, text }, i (i)}
				<li class={level === 'error' ? 'text-error' : 'text-base-content/80'}>{text}.</li>
			{/each}
		</ul>
	{/if}
</div>
