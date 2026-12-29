<script lang="ts">
	import { toneMarks } from '#lib/pinyin.js';
	import { canJoin, joinWithNext, readWords, setWord, splitWord } from '#lib/stories/edit.js';
	import type { StoryLine } from '#lib/stories/format.js';
	import { joinPinyin, resolveWord, wordText } from '#lib/stories/markup.js';
	import { getWriter } from './writer.js';

	interface Props {
		line: StoryLine;
		/** Position of the word in the sentence */
		index: number;
		onchange: (line: StoryLine) => void;
	}

	let { line, index, onchange }: Props = $props();

	const writer = getWriter();

	let words = $derived(readWords(line.zh));
	let word = $derived(words[index]);
	let text = $derived(wordText(word.raw));
	let isCompound = $derived(word.raw.includes('+'));

	/** The word without the meaning the author gave it here. Null when nobody knows it. */
	let known = $derived.by(() => {
		try {
			return resolveWord({ ...word, gloss: undefined }, writer.vocab, writer.lexicon);
		} catch {
			return null;
		}
	});
	let isOwn = $derived(writer.isOwnWord(text));
	let entry = $derived(isOwn ? writer.lexicon[text] : undefined);
	let isName = $derived(/^\p{Lu}/u.test(entry?.pinyin ?? ''));

	/** Other readings of the same characters: 还 is hái or huán */
	let readings = $derived.by(() => {
		if (isCompound || isOwn) return [];
		const other = Object.keys(writer.lexicon)
			.filter((key) => key.startsWith(`${text}[`))
			.map((key) => key.slice(text.length + 1, -1));
		const main = known && resolveDefault();
		const all = [...(main ? [main] : []), ...rowsOf(text), ...other];
		return [...new Map(all.map((pinyin) => [joinPinyin(pinyin), pinyin])).values()];
	});

	const rowsOf = (hanzi: string) => (writer.vocab.get(hanzi) ?? []).map(({ pinyin }) => pinyin);

	function resolveDefault(): string | null {
		try {
			return resolveWord({ raw: text, before: '', after: '' }, writer.vocab, writer.lexicon).pinyin;
		} catch {
			return null;
		}
	}

	function chooseReading(pinyin: string) {
		const isDefault = resolveDefault() === joinPinyin(pinyin);
		onchange(setWord(line, index, { raw: isDefault ? text : `${text}[${pinyin}]` }));
	}

	function setMeaning(value: string) {
		const gloss = value.replace(/[{}]/g, '');
		onchange(setWord(line, index, { gloss: gloss.trim() ? gloss : undefined }));
	}

	function setPinyin(value: string, name = isName) {
		const pinyin = toneMarks(value);
		const first = pinyin.charAt(0);
		const cased = (name ? first.toUpperCase() : first.toLowerCase()) + pinyin.slice(1);
		writer.setOwnWord(text, { pinyin: cased, en: entry?.en ?? '' });
	}

	function makeOwn() {
		writer.setOwnWord(text, { pinyin: known?.pinyin ?? '', en: known?.gloss ?? '' });
	}

	const id = $props.id();
</script>

<div class="space-y-3 rounded-box border border-base-300 p-4 text-sm">
	<p class="flex flex-wrap items-baseline gap-x-3">
		<span lang="zh-CN" class="hanzi text-3xl leading-none">{text}</span>
		{#if known}<span class="text-lg font-medium text-pinyin">{known.pinyin}</span>{/if}
	</p>

	{#if isOwn || !known}
		<p class="text-base-content/80">
			{isOwn
				? 'A word of this story. Changes count for all sentences.'
				: 'This word is in no list.'}
		</p>
		<div class="flex flex-wrap gap-3">
			<div class="min-w-40 flex-1">
				<label class="mb-1 block font-bold" for="{id}-pinyin">Pinyin</label>
				<input
					id="{id}-pinyin"
					class="input input-sm w-full"
					placeholder="wù or wu4"
					maxlength="60"
					autocapitalize="off"
					value={entry?.pinyin ?? ''}
					onchange={(e) => setPinyin(e.currentTarget.value)}
				/>
			</div>
			{#if !isName}
				<div class="min-w-40 flex-1">
					<label class="mb-1 block font-bold" for="{id}-meaning">Meaning</label>
					<input
						id="{id}-meaning"
						class="input input-sm w-full"
						placeholder="fog"
						maxlength="60"
						value={entry?.en ?? ''}
						onchange={(e) =>
							writer.setOwnWord(text, {
								pinyin: entry?.pinyin ?? '',
								en: e.currentTarget.value.trim()
							})}
					/>
				</div>
			{/if}
		</div>
		<label class="flex w-fit cursor-pointer items-center gap-2">
			<input
				type="checkbox"
				class="checkbox checkbox-sm"
				checked={isName}
				disabled={!entry?.pinyin}
				onchange={(e) => setPinyin(entry?.pinyin ?? '', e.currentTarget.checked)}
			/>
			It is a name, which needs no meaning
		</label>
	{:else}
		<div>
			<label class="mb-1 block font-bold" for="{id}-here">Meaning in this sentence</label>
			<input
				id="{id}-here"
				class="input input-sm w-full max-w-80"
				placeholder={known.gloss}
				maxlength="60"
				value={word.gloss ?? ''}
				oninput={(e) => setMeaning(e.currentTarget.value)}
			/>
		</div>
		{#if readings.length > 1}
			<div class="flex flex-wrap items-center gap-2" role="group" aria-label="Pinyin">
				<span class="font-bold" aria-hidden="true">Pinyin</span>
				{#each readings as pinyin (pinyin)}
					{@const isActive = joinPinyin(pinyin) === known.pinyin}
					<button
						type="button"
						class="btn btn-xs {isActive ? 'btn-primary' : ''}"
						aria-pressed={isActive}
						onclick={() => chooseReading(pinyin)}>{joinPinyin(pinyin)}</button
					>
				{/each}
			</div>
		{/if}
	{/if}

	<div class="flex flex-wrap gap-2">
		{#if canJoin(words, index)}
			<button
				type="button"
				class="btn btn-xs"
				onclick={() => onchange(joinWithNext(line, index, writer.isKnown))}
			>
				Join with <span lang="zh-CN" class="hanzi">{wordText(words[index + 1].raw)}</span>
			</button>
		{/if}
		{#if text.length > 1}
			<button
				type="button"
				class="btn btn-xs"
				onclick={() => onchange(splitWord(line, index, writer.isKnown))}>Split</button
			>
		{/if}
		{#if isOwn}
			<button type="button" class="btn btn-xs" onclick={() => writer.setOwnWord(text, null)}>
				Remove from the words of this story
			</button>
		{:else if known}
			<button type="button" class="btn btn-xs" onclick={makeOwn}
				>It is a name or another word</button
			>
		{/if}
	</div>
</div>
