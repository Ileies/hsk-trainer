<script lang="ts">
	import { beforeNavigate, goto, replaceState } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { ArrowDown, ArrowLeft, ArrowUp, Plus, Sparkles, Trash2 } from '@lucide/svelte';
	import { reportApiFailure, reportClientError } from '#lib/api.js';
	import LevelPicker from '#lib/components/LevelPicker.svelte';
	import { checkStory, type Place, type Problem } from '#lib/stories/check.js';
	import {
		allLines,
		emptyLine,
		emptyStory,
		knownWords,
		plainChinese,
		plainEnglish,
		readWords,
		setChinese,
		setEnglish,
		splitWord,
		tidyStory,
		useOwnWord
	} from '#lib/stories/edit.js';
	import type { StoryFile, StoryLine } from '#lib/stories/format.js';
	import { buildVocabIndex, type LexiconEntry } from '#lib/stories/markup.js';
	import type { PageData } from './$types';
	import Preview from './Preview.svelte';
	import QuestionsEditor from './QuestionsEditor.svelte';
	import SentenceEditor from './SentenceEditor.svelte';
	import { setWriter } from './writer.js';

	let { data }: { data: PageData } = $props();

	// The page creates a new writer for every story, so all of this is only read once
	// svelte-ignore state_referenced_locally
	const { draft, penName, forLibrary, lexicon: appLexicon, hasAI, isAdmin, words } = data;

	const vocab = buildVocabIndex(words);

	function toEdit(content: StoryFile): StoryFile {
		const copy = structuredClone(content);
		if (copy.chapters.length === 0) copy.chapters = emptyStory().chapters;
		// There is always a line to click on
		for (const chapter of copy.chapters) {
			if (chapter.paragraphs.length === 0) chapter.paragraphs.push([emptyLine()]);
		}
		return copy;
	}

	let story = $state(toEdit(draft?.content ?? emptyStory()));
	let authorName = $state(draft?.authorName ?? penName);
	let official = $state(draft?.official ?? forLibrary);

	let id = $state(draft?.id ?? null);
	let updatedAt = $state(draft?.updatedAt ?? null);
	let isPublished = $state(draft?.isPublished ?? false);
	const isBundled = draft?.isBundled ?? false;

	const serialize = () => JSON.stringify([story, authorName, official]);
	let savedState = $state.raw(serialize());
	let isDirty = $derived(serialize() !== savedState);

	// --- Words ---

	let lexicon = $derived({ ...appLexicon, ...story.words });
	let isKnown = $derived(knownWords(vocab, lexicon));
	const isOwnWord = (word: string) => Object.hasOwn(story.words ?? {}, word);

	function setOwnWord(word: string, entry: LexiconEntry | null) {
		if (entry) {
			const isNew = !isOwnWord(word);
			story.words = { ...story.words, [word]: entry };
			if (isNew) for (const line of allLines(story)) Object.assign(line, useOwnWord(line, word));
			return;
		}
		story.words = Object.fromEntries(
			Object.entries(story.words ?? {}).filter(([own]) => own !== word)
		);
		if (isKnown(word)) return;
		for (const line of allLines(story)) {
			let index;
			while ((index = readWords(line.zh).findIndex(({ raw }) => raw === word)) >= 0) {
				const next = splitWord(line, index, isKnown);
				if (next.zh === line.zh) break;
				Object.assign(line, next);
			}
		}
	}

	setWriter({
		vocab,
		get lexicon() {
			return lexicon;
		},
		get isKnown() {
			return isKnown;
		},
		isOwnWord,
		setOwnWord
	});

	// --- Problems ---

	let report = $derived(checkStory($state.snapshot(story), vocab, appLexicon));
	let problems = $derived.by<Problem[]>(() => {
		if (official || authorName.trim()) return report.problems;
		const missing: Problem = {
			level: 'error',
			text: 'The pen name is missing',
			at: { part: 'story' }
		};
		return [missing, ...report.problems];
	});
	let errors = $derived(problems.filter(({ level }) => level === 'error'));
	let hints = $derived(problems.filter(({ level, at }) => level === 'hint' && at.part === 'story'));
	let problemsByPlace = $derived(Map.groupBy(problems, ({ at }) => keyOf(at)));

	const keyOf = (at: Place) =>
		[at.part, 'chapter' in at ? at.chapter : '', 'line' in at ? at.line : ''].join();
	const problemsAt = (at: Place) => problemsByPlace.get(keyOf(at)) ?? [];

	// --- Moving around ---

	let current = $state(0);
	let chapter = $derived(story.chapters[current]);
	let isPreview = $state(false);
	/** The sentence or title that is being written */
	let open = $state.raw<StoryLine | null>(null);
	if (!draft) open = story.title;

	let starts = $derived(
		chapter.paragraphs.map((_, p) =>
			chapter.paragraphs.slice(0, p).reduce((sum, { length }) => sum + length, 0)
		)
	);

	const basicsId = $props.id();
	const questionsId = `${basicsId}-questions`;

	function show({ at }: Problem) {
		isPreview = false;
		if ('chapter' in at) current = at.chapter;
		const scrollTo = (element: string) =>
			setTimeout(() => document.getElementById(element)?.scrollIntoView({ behavior: 'smooth' }));
		if (at.part === 'story') scrollTo(basicsId);
		else if (at.part === 'questions') scrollTo(questionsId);
		else if (at.part === 'title') open = story.title;
		else if (at.part === 'chapterTitle') open = chapter.title ?? null;
		else if (at.part === 'line') open = chapter.paragraphs.flat()[at.line];
	}

	// --- Sentences ---

	const change = (line: StoryLine, next: StoryLine) => Object.assign(line, next);

	function addAfter(p: number, i: number) {
		chapter.paragraphs[p].splice(i + 1, 0, emptyLine());
		open = chapter.paragraphs[p][i + 1];
	}

	function next(p: number, i: number) {
		const following = chapter.paragraphs[p][i + 1] ?? chapter.paragraphs[p + 1]?.[0];
		if (following) open = following;
		else if (chapter.paragraphs[p][i].zh) addAfter(p, i);
	}

	function startParagraph(p: number, i: number) {
		const rest = chapter.paragraphs[p].splice(i + 1);
		chapter.paragraphs.splice(p + 1, 0, rest.length > 0 ? rest : [emptyLine()]);
		open = chapter.paragraphs[p + 1][0];
	}

	function joinParagraph(p: number) {
		const [lines] = chapter.paragraphs.splice(p, 1);
		chapter.paragraphs[p - 1].push(...lines);
	}

	function remove(p: number, i: number) {
		chapter.paragraphs[p].splice(i, 1);
		if (chapter.paragraphs[p].length === 0) chapter.paragraphs.splice(p, 1);
		if (chapter.paragraphs.length === 0) chapter.paragraphs.push([emptyLine()]);
		open = null;
	}

	function move(p: number, i: number, step: -1 | 1) {
		const from = chapter.paragraphs[p];
		const [line] = from.splice(i, 1);
		const target = i + step;
		// With the sentence taken out, the last place is the length
		if (target >= 0 && target <= from.length) {
			from.splice(target, 0, line);
			return;
		}
		const to = chapter.paragraphs[p + step];
		if (step === 1) to.unshift(line);
		else to.push(line);
		if (from.length === 0) chapter.paragraphs.splice(p, 1);
	}

	/** A pasted text takes the place of the empty sentence */
	function pasteText(p: number, i: number, paragraphs: string[][]) {
		const pasted = paragraphs.map((sentences) =>
			sentences.map((text) => setChinese(emptyLine(), text, isKnown))
		);
		const [first, ...rest] = pasted[0];
		change(chapter.paragraphs[p][i], first);
		const after = chapter.paragraphs[p].splice(i + 1);
		chapter.paragraphs[p].push(...rest);
		chapter.paragraphs.splice(p + 1, 0, ...pasted.slice(1));
		chapter.paragraphs[p + pasted.length - 1].push(...after);
	}

	function pasteTranslations(p: number, i: number, translations: string[]) {
		const lines = chapter.paragraphs.flat().slice(starts[p] + i);
		translations.forEach((text, n) => {
			if (lines[n]) change(lines[n], setEnglish(lines[n], text));
		});
	}

	// --- Chapters ---

	function addChapter() {
		story.chapters.push({ ...emptyStory().chapters[0], title: emptyLine() });
		story.chapters[0].title ??= emptyLine();
		current = story.chapters.length - 1;
		open = story.chapters[current].title!;
	}

	function removeChapter() {
		if (!confirm(`Delete chapter ${current + 1} with all its sentences?`)) return;
		story.chapters.splice(current, 1);
		current = Math.max(0, current - 1);
		if (story.chapters.length === 1) delete story.chapters[0].title;
		open = null;
	}

	// --- AI ---

	/** At the same time, so that a long story does not take minutes */
	const AI_REQUESTS = 3;
	let aiFailure = $state('');
	let aiProgress = $state.raw<{ done: number; total: number } | null>(null);

	/** Lines the AI can help with: they have a text, but the reader could not show them yet */
	let unfinished = $derived(
		allLines(story).filter((line, n) => {
			const at = report.lines[n]?.at;
			return line.zh && at && problemsAt(at).some(({ level }) => level === 'error');
		})
	);

	/** False when it is no use to try the next sentence */
	async function annotate(line: StoryLine): Promise<boolean> {
		aiFailure = '';
		const lines = allLines(story);
		const isText = story.chapters.some(({ paragraphs }) => paragraphs.flat().includes(line));
		const before = { zh: plainChinese(line.zh), en: plainEnglish(line.en) };
		const position = lines.indexOf(line);
		try {
			const res = await fetch('/api/story-annotate', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					...before,
					hskLevel: story.hskLevel,
					words: story.words ?? {},
					context: lines
						.slice(Math.max(0, position - 3), position)
						.map(({ zh }) => plainChinese(zh))
				})
			});
			if (!res.ok) {
				aiFailure = await reportApiFailure('story-annotate', res);
				// One sentence can be too hard, everything else would happen again
				return res.status === 502;
			}
			const result = await res.json();
			// The author went on writing in the meantime
			if (plainChinese(line.zh) !== before.zh || plainEnglish(line.en) !== before.en) return true;
			change(line, { zh: result.zh, en: isText ? result.en : plainEnglish(result.en) });
			for (const [word, entry] of Object.entries<LexiconEntry>(result.words)) {
				if (!isOwnWord(word)) setOwnWord(word, entry);
			}
			return true;
		} catch (err) {
			reportClientError('story-annotate', err);
			aiFailure = 'The server could not be reached';
			return false;
		}
	}

	async function annotateAll() {
		const queue = [...unfinished];
		const total = queue.length;
		aiProgress = { done: 0, total };
		const work = async () => {
			for (let line = queue.shift(); line && aiProgress; line = queue.shift()) {
				if (!(await annotate(line))) queue.length = 0;
				if (aiProgress) aiProgress = { done: aiProgress.done + 1, total };
			}
		};
		await Promise.all(Array.from({ length: AI_REQUESTS }, work));
		aiProgress = null;
	}

	// --- Saving ---

	let isSaving = $state(false);
	let failure = $state('');
	let justSaved = $state(false);

	async function request(method: 'POST' | 'DELETE', body: object): Promise<Response | null> {
		failure = '';
		isSaving = true;
		try {
			const res = await fetch('/api/story', {
				method,
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(body)
			});
			if (res.ok) return res;
			failure = await reportApiFailure('story', res);
		} catch (err) {
			reportClientError('story', err);
			failure = 'The server could not be reached';
		} finally {
			isSaving = false;
		}
		return null;
	}

	async function save(publish: boolean) {
		if (isSaving) return;
		if (publish && errors.length > 0) {
			show(errors[0]);
			return;
		}
		const state = serialize();
		const content = tidyStory($state.snapshot(story));
		const isFirstTime = publish && !isPublished;
		const res = await request('POST', { id, updatedAt, content, authorName, official, publish });
		if (!res) return;
		const saved = await res.json();
		const isNew = id === null;
		({ id, updatedAt, isPublished } = saved);
		savedState = state;
		justSaved = true;
		if (isFirstTime) await goto(resolve('/stories/[id]', { id: saved.id }));
		else if (isNew) await replaceState(resolve('/stories/write/[[id]]', { id: saved.id }), {});
	}

	async function removeStory() {
		const question = isBundled
			? 'Bring back the original story? Your changes will be lost.'
			: 'Delete this story? This cannot be undone.';
		if (!confirm(question) || !(await request('DELETE', { id }))) return;
		savedState = serialize();
		if (isBundled) await goto(resolve('/stories/[id]', { id: id! }));
		else await goto(resolve('/stories/mine'));
	}

	function download() {
		const content = `${JSON.stringify(tidyStory($state.snapshot(story)), null, '\t')}\n`;
		const link = document.createElement('a');
		link.href = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
		link.download = `${id ?? 'story'}.json`;
		link.click();
		URL.revokeObjectURL(link.href);
	}

	beforeNavigate((navigation) => {
		if (!isDirty) return;
		// When the page is closed, the browser asks on its own
		if (navigation.willUnload || !confirm('Leave without saving? Your changes will be lost.')) {
			navigation.cancel();
		}
	});
</script>

<svelte:head>
	<title>{plainEnglish(story.title.en) || 'New story'} - HSK Trainer</title>
</svelte:head>

<svelte:window
	onkeydown={(e) => {
		if (e.key !== 's' || !(e.ctrlKey || e.metaKey)) return;
		e.preventDefault();
		save(isPublished);
	}}
/>

<div class="mx-auto max-w-3xl space-y-8">
	<header class="space-y-3">
		<a
			href={id !== null && isPublished
				? resolve('/stories/[id]', { id })
				: resolve('/stories/mine')}
			class="inline-flex items-center gap-1.5 text-base-content/80 underline-offset-4 hover:underline"
		>
			<ArrowLeft size={18} />
			{id !== null && isPublished ? 'Back to the story' : 'Your stories'}
		</a>
		<h1 class="page-title">{id === null ? 'Write a story' : 'Edit the story'}</h1>
		{#if isBundled && updatedAt !== null}
			<p class="text-base-content/80">
				{isPublished
					? 'Readers see your version instead of the original.'
					: 'Readers see the original until you publish your version.'}
			</p>
		{/if}
		<details class="text-base-content/80">
			<summary class="w-fit cursor-pointer font-bold">What makes a good story</summary>
			<ul class="mt-2 list-disc space-y-1 pl-5">
				<li>Somebody wants something, something gets in the way, and the end is a surprise.</li>
				<li>Most words are from the level or below. A new word comes back several times.</li>
				<li>The translation is natural English and stays in one tense.</li>
				<li>Nearly every Chinese word is linked. Readers see it in place of the English one.</li>
				<li>Three questions about the plot at the end.</li>
			</ul>
		</details>
	</header>

	<section id={basicsId} class="sheet scroll-mt-20 space-y-5 p-5 sm:p-6">
		<div>
			<h2 class="mb-2 text-xl font-bold">Title</h2>
			{@render row(story.title, { part: 'title' }, 'Add a title')}
		</div>
		<LevelPicker
			value={story.hskLevel}
			all={false}
			onselect={(level) => (story.hskLevel = level ?? 1)}
		/>
		<div>
			<label for="{basicsId}-description" class="mb-1 block font-bold">What it is about</label>
			<textarea
				id="{basicsId}-description"
				class="textarea field-sizing-content min-h-16 w-full"
				placeholder="One or two sentences in English that make people want to read it"
				maxlength="500"
				bind:value={story.description}
			></textarea>
		</div>
		<div>
			<label for="{basicsId}-name" class="mb-1 block font-bold">Your pen name</label>
			<input
				id="{basicsId}-name"
				class="input w-full max-w-80"
				maxlength="40"
				autocomplete="nickname"
				bind:value={authorName}
			/>
			<p class="mt-1 text-sm text-base-content/75">
				Readers see this name{official ? ', if you enter one' : ''}. Nobody sees your email address.
			</p>
		</div>
		{#if isAdmin && !isBundled}
			<label class="flex w-fit cursor-pointer items-center gap-2">
				<input type="checkbox" class="checkbox checkbox-sm" bind:checked={official} />
				Show it in the library instead of the community
			</label>
		{/if}
	</section>

	<section class="space-y-4">
		<div class="flex flex-wrap items-center justify-between gap-3">
			<div class="flex flex-wrap items-center gap-2" role="group" aria-label="Chapters">
				{#if story.chapters.length === 1}
					<h2 class="mr-2 text-2xl font-extrabold tracking-tight">Text</h2>
				{:else}
					{#each story.chapters.keys() as c (c)}
						<button
							type="button"
							class="btn btn-sm {c === current ? 'btn-primary' : ''}"
							aria-label="Chapter {c + 1}"
							aria-pressed={c === current}
							onclick={() => {
								current = c;
								open = null;
							}}>{c + 1}</button
						>
					{/each}
				{/if}
				<button type="button" class="btn btn-ghost btn-sm" onclick={addChapter}>
					<Plus size={16} /> Chapter
				</button>
				{#if story.chapters.length > 1}
					<button type="button" class="btn btn-ghost btn-sm" onclick={removeChapter}>
						<Trash2 size={16} /> Delete this chapter
					</button>
				{/if}
			</div>
			<button
				type="button"
				class="btn btn-sm {isPreview ? 'btn-active' : ''}"
				aria-pressed={isPreview}
				onclick={() => (isPreview = !isPreview)}
			>
				Preview
			</button>
		</div>

		{#if isPreview}
			<Preview {chapter} />
		{:else}
			{#if story.chapters.length > 1 && chapter.title}
				<div class="sheet p-3">
					{@render row(
						chapter.title,
						{ part: 'chapterTitle', chapter: current },
						'Add a title for this chapter'
					)}
				</div>
			{/if}

			{#if hasAI && (unfinished.length > 1 || aiProgress)}
				<div class="flex flex-wrap items-center gap-3">
					{#if aiProgress}
						<span class="loading loading-sm loading-spinner"></span>
						<span role="status">{aiProgress.done} of {aiProgress.total}</span>
						<button type="button" class="btn btn-sm" onclick={() => (aiProgress = null)}
							>Stop</button
						>
					{:else}
						<button type="button" class="btn btn-sm" onclick={annotateAll}>
							<Sparkles size={14} /> Link {unfinished.length} sentences with AI
						</button>
						<span class="text-sm text-base-content/75">
							Translates what has no translation yet. Check the result.
						</span>
					{/if}
				</div>
			{/if}
			{#if aiFailure}
				<p class="text-error" role="alert">The AI did not help: {aiFailure}.</p>
			{/if}

			{#each chapter.paragraphs as paragraph, p (paragraph)}
				<div class="sheet space-y-1 p-3">
					{#each paragraph as line, i (line)}
						{@render row(
							line,
							{ part: 'line', chapter: current, line: starts[p] + i },
							p === 0 && i === 0
								? 'Write the first sentence, or paste a whole text'
								: 'Empty sentence',
							{ p, i }
						)}
					{/each}
					{#if paragraph.at(-1) !== open}
						<button
							type="button"
							class="btn text-base-content/75 btn-ghost btn-sm"
							onclick={() => addAfter(p, paragraph.length - 1)}
						>
							<Plus size={16} /> Sentence
						</button>
					{/if}
				</div>
			{/each}

			{#if report.hardWords.size > 0}
				<p class="text-sm text-base-content/80">
					Above HSK {story.hskLevel}:
					<span lang="zh-CN" class="hanzi text-lg">{[...report.hardWords.keys()].join('、')}</span>
				</p>
			{/if}
		{/if}
	</section>

	{#if !isPreview}
		<section id={questionsId} class="scroll-mt-20 space-y-4">
			<h2 class="text-2xl font-extrabold tracking-tight">
				Questions{story.chapters.length > 1 ? ` for chapter ${current + 1}` : ''}
			</h2>
			{#key chapter}
				<QuestionsEditor
					bind:questions={chapter.questions}
					problems={problemsAt({ part: 'questions', chapter: current }).filter(
						({ level }) => level === 'error'
					)}
				/>
			{/key}
		</section>
	{/if}

	{#if isAdmin || (id !== null && updatedAt !== null)}
		<section class="flex flex-wrap gap-2 border-t border-base-300 pt-6">
			{#if isAdmin}
				<button type="button" class="btn btn-sm" onclick={download}>Download as JSON</button>
			{/if}
			{#if id !== null && updatedAt !== null}
				{#if isPublished}
					<button type="button" class="btn btn-sm" disabled={isSaving} onclick={() => save(false)}>
						{isBundled ? 'Show the original for now' : 'Take it offline'}
					</button>
				{/if}
				<button
					type="button"
					class="btn btn-sm btn-error"
					disabled={isSaving}
					onclick={removeStory}
				>
					{isBundled ? 'Bring back the original' : 'Delete the story'}
				</button>
			{/if}
		</section>
	{/if}

	<div
		class="sticky bottom-16 z-20 -mx-4 space-y-2 border-t border-base-300 bg-base-100 px-4 py-3 md:bottom-0 md:mx-0"
	>
		{#if failure}<p class="text-error" role="alert">Not saved: {failure}</p>{/if}
		<div class="flex flex-wrap items-center justify-between gap-3">
			<div class="min-w-0 flex-1 basis-56 text-sm">
				{#if errors.length > 0}
					<button
						type="button"
						class="cursor-pointer text-left underline underline-offset-4"
						onclick={() => show(errors[0])}
					>
						{errors[0].text}{errors.length > 1 ? `, and ${errors.length - 1} more` : ''}
					</button>
				{:else}
					<p>{hints[0] ? `${hints[0].text}.` : 'Everything is complete.'}</p>
				{/if}
				<p class="text-base-content/75" role="status">
					{isPublished ? 'Published' : 'Draft'}{isDirty
						? ', changes not saved'
						: justSaved
							? ', saved'
							: ''}
				</p>
			</div>
			<div class="flex gap-2">
				{#if isPublished}
					<button
						type="button"
						class="btn btn-primary"
						disabled={isSaving || !isDirty}
						onclick={() => save(true)}>Save changes</button
					>
				{:else}
					<button
						type="button"
						class="btn"
						disabled={isSaving || !isDirty}
						onclick={() => save(false)}>Save draft</button
					>
					<button
						type="button"
						class="btn btn-primary"
						disabled={isSaving}
						onclick={() => save(true)}>Publish</button
					>
				{/if}
			</div>
		</div>
	</div>
</div>

{#snippet row(line: StoryLine, at: Place, placeholder: string, position?: { p: number; i: number })}
	{@const own = problemsAt(at)}
	{@const error = own.find(({ level }) => level === 'error')}
	{#if open === line}
		<div class="space-y-4 rounded-box bg-base-100 p-3 ring-2 ring-base-content/60">
			<SentenceEditor
				{line}
				problems={own}
				isTitle={!position}
				onchange={(next) => change(line, next)}
				onannotate={hasAI ? async () => void (await annotate(line)) : null}
				onnext={position ? () => next(position.p, position.i) : () => (open = null)}
				onpastetext={position && ((texts) => pasteText(position.p, position.i, texts))}
				onpastetranslations={position &&
					((texts) => pasteTranslations(position.p, position.i, texts))}
			/>
			<div class="flex flex-wrap items-center gap-1.5">
				{#if position}
					{@const { p, i } = position}
					{@const isFirst = p === 0 && i === 0}
					{@const isLast =
						p === chapter.paragraphs.length - 1 && i === chapter.paragraphs[p].length - 1}
					<button
						type="button"
						class="btn btn-square btn-ghost btn-sm"
						aria-label="Move up"
						disabled={isFirst}
						onclick={() => move(p, i, -1)}><ArrowUp size={16} /></button
					>
					<button
						type="button"
						class="btn btn-square btn-ghost btn-sm"
						aria-label="Move down"
						disabled={isLast}
						onclick={() => move(p, i, 1)}><ArrowDown size={16} /></button
					>
					<button
						type="button"
						class="btn btn-square btn-ghost btn-sm"
						aria-label="Delete the sentence"
						onclick={() => remove(p, i)}><Trash2 size={16} /></button
					>
					{#if i === 0 && p > 0}
						<button type="button" class="btn btn-ghost btn-sm" onclick={() => joinParagraph(p)}>
							Join with the paragraph above
						</button>
					{/if}
					<button type="button" class="btn btn-ghost btn-sm" onclick={() => startParagraph(p, i)}>
						New paragraph
					</button>
					<button type="button" class="btn ml-auto btn-sm" onclick={() => next(p, i)}>
						Next sentence
					</button>
				{:else}
					<button type="button" class="btn ml-auto btn-sm" onclick={() => (open = null)}
						>Done</button
					>
				{/if}
			</div>
		</div>
	{:else}
		<button
			type="button"
			class="block w-full cursor-pointer rounded-lg px-3 py-1.5 text-left transition-colors hover:bg-base-200"
			onclick={() => (open = line)}
		>
			{#if line.zh || line.en}
				<span lang="zh-CN" class="hanzi mr-2 text-2xl leading-snug">{plainChinese(line.zh)}</span>
				<span class="text-base-content/80">{plainEnglish(line.en)}</span>
				{#if error}<span class="block text-sm text-error">{error.text}</span>{/if}
			{:else}
				<span class="text-base-content/70">{placeholder}</span>
			{/if}
		</button>
	{/if}
{/snippet}
