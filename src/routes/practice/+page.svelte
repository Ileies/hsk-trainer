<script lang="ts">
	import type { PageData } from './$types';
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import {
		CheckCircle,
		XCircle,
		ChevronRight,
		Eye,
		ArrowLeft,
		Loader,
		Sparkles,
		Star,
		Wrench
	} from '@lucide/svelte';
	import { tick, untrack } from 'svelte';
	import { SvelteURLSearchParams } from 'svelte/reactivity';
	import { practiceSession, type WordResult, type PracticeWord } from '#lib/app.svelte.js';
	import { renderMarkdown } from '#lib/markdown.js';
	import { maskSentences } from '#lib/example-sentences.js';
	import { readTextStream, reportApiFailure, reportClientError } from '#lib/api.js';

	let { data }: { data: PageData } = $props();

	type PracticeNextResponse = {
		word: PracticeWord | null;
		remaining: number;
		total: number;
		learned: number;
		needsReset: boolean;
	};

	// Transient loading/UI state that doesn't need to survive navigation
	let loading = $state(false);
	let submitting = $state(false);
	let inputEl: HTMLInputElement | undefined = $state();

	// Read-only derived aliases so the template doesn't need to change much
	const currentWord = $derived(practiceSession.word);
	const remaining = $derived(practiceSession.remaining);
	const total = $derived(practiceSession.total);
	const explaining = $derived(practiceSession.explainRun !== null);

	function parseExplanation(text: string, word: { pinyin: string; hanzi: string }) {
		const pinyinPattern = word.pinyin
			.split(/\s+/)
			.map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
			.join('\\s*');
		const hanziEscaped = word.hanzi.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
		const bolded = text
			.replace(new RegExp(pinyinPattern, 'gi'), '**$&**')
			.replace(new RegExp(hanziEscaped, 'g'), '**$&**');
		return renderMarkdown(bolded);
	}

	const maskedExampleSentences = $derived(
		currentWord?.exampleSentences && maskSentences(currentWord.exampleSentences, currentWord)
	);
	const fixingHint = $derived(
		currentWord !== null && practiceSession.fixingHintId === currentWord.id
	);

	// Initialise aiCheck from localStorage once on component mount
	$effect(() => {
		const stored = localStorage.getItem('aiCheck');
		if (stored !== null) practiceSession.aiCheck = stored === 'true';
	});

	// Sync server data into session state.
	// Uses untrack() for practiceSession fields so this effect only re-runs
	// when server data changes - not when we write to practiceSession ourselves.
	// That prevents a feedback loop where our writes trigger another init cycle.
	$effect(() => {
		const serverWord = data.word;
		const serverRemaining = data.remaining;
		const serverTotal = data.total;
		const serverHsk = data.hsk ?? null;

		practiceSession.remaining = serverRemaining;
		practiceSession.total = serverTotal;

		const needsInit =
			untrack(() => practiceSession.wordId) === null ||
			(serverHsk !== null && untrack(() => practiceSession.hsk) !== serverHsk);

		if (needsInit) {
			practiceSession.hsk = serverHsk;
			practiceSession.word = serverWord;
			practiceSession.wordId = serverWord?.id ?? null;
			practiceSession.phase = 'input';
			practiceSession.answer = '';
			practiceSession.result = null;
			practiceSession.showHint = false;
			practiceSession.explanation = null;
			practiceSession.explainRun = null;
			practiceSession.aiCorrected = false;
			practiceSession.aiReason = null;
			practiceSession.loadError = null;
			practiceSession.starred = serverWord?.starred ?? false;
			practiceSession.repairing = false;
			practiceSession.repaired = false;
			practiceSession.repairError = null;
			practiceSession.hintError = null;
			practiceSession.showVocab = false;
			practiceSession.shownEnglish = null;
			practiceSession.seenIds = [];
			practiceSession.sessionStartTotal = serverRemaining > 0 ? serverRemaining : 0;
		}
	});

	$effect(() => {
		if (practiceSession.phase === 'input' && inputEl) {
			inputEl.focus();
		}
	});

	function toggleAiCheck() {
		practiceSession.aiCheck = !practiceSession.aiCheck;
		localStorage.setItem('aiCheck', String(practiceSession.aiCheck));
	}

	async function explain() {
		const word = practiceSession.result?.word ?? currentWord;
		if (!word || explaining) return;
		const run = Symbol('explain');
		practiceSession.explainRun = run;
		practiceSession.explanation = null;
		try {
			const res = await fetch('/api/explain', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					wordId: word.id,
					userAnswer: practiceSession.result?.userAnswer ?? ''
				})
			});
			if (!res.ok) {
				await reportApiFailure('explain', res);
				throw new Error(`explain HTTP ${res.status}`);
			}
			for await (const text of readTextStream(res)) {
				if (practiceSession.explainRun !== run) return;
				practiceSession.explanation = (practiceSession.explanation ?? '') + text;
			}
		} catch (err) {
			reportClientError('explain', err);
			if (practiceSession.explainRun === run) {
				practiceSession.explanation = 'Could not load explanation. Please try again.';
			}
		} finally {
			if (practiceSession.explainRun === run) practiceSession.explainRun = null;
		}
	}

	async function repair() {
		const word = practiceSession.result?.word ?? currentWord;
		if (!word || practiceSession.repairing) return;
		practiceSession.repairing = true;
		practiceSession.repairError = null;
		try {
			const res = await fetch('/api/repair', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					wordId: word.id,
					hanzi: word.hanzi,
					pinyin: word.pinyin,
					pinyinPlain: word.pinyinPlain,
					english: word.english,
					explanation: practiceSession.explanation
				})
			});
			if (!res.ok) {
				await reportApiFailure('repair', res);
				throw new Error('Repair failed');
			}
			const corrected = await res.json();
			if (practiceSession.result) {
				practiceSession.result = {
					...practiceSession.result,
					word: { ...practiceSession.result.word, english: corrected.english }
				};
			} else {
				practiceSession.shownEnglish = corrected.english;
			}
			practiceSession.repaired = true;
		} catch (err) {
			reportClientError('repair', err);
			practiceSession.repairError = 'Could not repair the flashcard. Please try again.';
		} finally {
			practiceSession.repairing = false;
		}
	}

	async function fixHint() {
		const wordId = currentWord?.id;
		if (wordId === undefined || fixingHint) return;
		practiceSession.fixingHintId = wordId;
		practiceSession.hintError = null;
		try {
			const res = await fetch('/api/repair-hint', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ wordId })
			});
			if (!res.ok) {
				await reportApiFailure('repair-hint', res);
				throw new Error(`repair-hint HTTP ${res.status}`);
			}
			const { exampleSentences } = (await res.json()) as { exampleSentences: string };
			// The answer may have been checked in the meantime, or the next word may be shown
			if (practiceSession.word?.id === wordId) {
				practiceSession.word.exampleSentences = exampleSentences;
			}
			if (practiceSession.result?.word.id === wordId) {
				practiceSession.result.word.exampleSentences = exampleSentences;
			}
		} catch (err) {
			reportClientError('repair-hint', err);
			if (practiceSession.word?.id === wordId) {
				practiceSession.hintError = 'Could not fix the hint. Please try again.';
			}
		} finally {
			if (practiceSession.fixingHintId === wordId) practiceSession.fixingHintId = null;
		}
	}

	function handleKeydown(e: KeyboardEvent) {
		if (e.key === 'Enter' && practiceSession.phase === 'feedback' && !loading) {
			e.preventDefault();
			next();
		}
	}

	async function toggleStar(wordId: number) {
		practiceSession.starred = !practiceSession.starred;
		await fetch('/api/star', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ wordId, starred: practiceSession.starred })
		});
	}

	function setFilter(hsk: number | null) {
		// Setting wordId = null forces the sync $effect to re-init when new data
		// arrives, even if the HSK level comparison hasn't changed yet.
		practiceSession.wordId = null;
		const params = new SvelteURLSearchParams();
		if (hsk) params.set('hsk', String(hsk));
		goto(`${resolve('/practice')}${buildPracticeSearch(params)}`, {
			replaceState: true,
			refreshAll: true
		});
	}

	function buildNextParams(lastId: number | null, newSeenIds: number[]) {
		const params = new SvelteURLSearchParams(new URL(page.url.href).searchParams);
		// Always reflect the session's hsk filter - the URL may have lost it
		// (e.g. after navigating back via the plain /practice nav link)
		if (practiceSession.hsk) {
			params.set('hsk', String(practiceSession.hsk));
		} else {
			params.delete('hsk');
		}
		params.delete('exclude');
		params.delete('last');
		if (newSeenIds.length > 0) params.set('exclude', newSeenIds.join(','));
		if (lastId) params.set('last', String(lastId));
		return params;
	}

	function buildPracticeSearch(params: SvelteURLSearchParams) {
		return params.size ? `?${params}` : '';
	}

	async function loadSessionWord(lastId: number | null, newSeenIds: number[]) {
		loading = true;
		practiceSession.loadError = null;
		const params = buildNextParams(lastId, newSeenIds);

		try {
			const res = await fetch(`/api/practice-next${params.size ? '?' + params : ''}`);
			if (!res.ok) throw new Error('Could not load next word');
			const nextData = (await res.json()) as PracticeNextResponse;

			practiceSession.seenIds = newSeenIds;
			practiceSession.word = nextData.word;
			practiceSession.wordId = nextData.word?.id ?? null;
			practiceSession.remaining = nextData.remaining;
			practiceSession.total = nextData.total;
			goto(`${resolve('/practice')}${buildPracticeSearch(params)}`, {
				shallow: true,
				replace: true,
				state: page.state
			});

			practiceSession.answer = '';
			practiceSession.result = null;
			practiceSession.explanation = null;
			practiceSession.explainRun = null;
			practiceSession.showHint = false;
			practiceSession.aiCorrected = false;
			practiceSession.aiReason = null;
			practiceSession.starred = nextData.word?.starred ?? false;
			practiceSession.repairing = false;
			practiceSession.repaired = false;
			practiceSession.repairError = null;
			practiceSession.hintError = null;
			practiceSession.showVocab = false;
			practiceSession.shownEnglish = null;
			practiceSession.phase = 'input';
			loading = false;

			await tick();
			inputEl?.focus();
		} catch {
			practiceSession.loadError = 'Could not load the next word. Please try again.';
			loading = false;
		}
	}

	async function next() {
		const currentId = practiceSession.result?.word.id ?? currentWord?.id ?? null;
		const newSeenIds =
			currentId !== null ? [...practiceSession.seenIds, currentId] : practiceSession.seenIds;
		await loadSessionWord(currentId, newSeenIds);
	}

	const LEVEL_COLORS = [
		'badge-primary',
		'badge-secondary',
		'badge-accent',
		'badge-warning',
		'badge-error',
		'badge-neutral'
	];
</script>

<svelte:window onkeydown={handleKeydown} />
<svelte:head
	><title>Practice{practiceSession.hsk ? ` - HSK ${practiceSession.hsk}` : ''} - HSK Trainer</title
	></svelte:head
>

{#snippet hint(sentences: string)}
	<div class="border-t border-base-content/10 pt-4">
		{#if practiceSession.showHint}
			<div class="text-sm leading-relaxed whitespace-pre-line text-base-content/70">
				{sentences}
			</div>
			<div class="mt-2 flex gap-1">
				<button
					class="btn text-base-content/40 btn-ghost btn-xs"
					onclick={() => (practiceSession.showHint = false)}>Hide hint</button
				>
				<button
					class="btn gap-1 text-base-content/40 btn-ghost btn-xs"
					title="Replace these sentences with new ones"
					onclick={fixHint}
					disabled={fixingHint}
				>
					{#if fixingHint}
						<Loader size={12} class="animate-spin" />
						Fixing...
					{:else}
						<Wrench size={12} />
						Fix hint
					{/if}
				</button>
			</div>
			{#if practiceSession.hintError}
				<p class="mt-1 text-sm text-error">{practiceSession.hintError}</p>
			{/if}
		{:else}
			<button
				class="btn gap-1 text-base-content/50 btn-ghost btn-sm"
				onclick={() => (practiceSession.showHint = true)}>Show hint</button
			>
		{/if}
	</div>
{/snippet}

<!-- Top bar -->

<div class="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center">
	<a href={resolve('/')} class="btn gap-1 self-start btn-ghost btn-sm"
		><ArrowLeft size={16} />Dashboard</a
	>

	<div class="flex flex-1 justify-start sm:justify-center">
		<span class="text-sm font-semibold text-base-content/70"
			>{practiceSession.hsk ? `HSK ${practiceSession.hsk}` : 'All levels'}</span
		>
	</div>

	<div class="flex flex-col items-end gap-1 self-start sm:self-center">
		<label
			class="flex cursor-pointer items-center gap-1.5"
			title="AI checks whether mistakes are really wrong"
		>
			<span class="text-xs text-base-content/40">AI Check</span>
			<input
				type="checkbox"
				class="toggle toggle-primary toggle-xs"
				checked={practiceSession.aiCheck}
				onchange={toggleAiCheck}
			/>
		</label>
	</div>
</div>

<!-- Progress bar -->
{#if practiceSession.sessionStartTotal > 0}
	<div class="mb-6">
		<div class="mb-1 flex justify-between text-xs text-base-content/50">
			<span>{practiceSession.seenIds.length} done this session</span>
			<span>{practiceSession.sessionStartTotal - practiceSession.seenIds.length} remaining</span>
		</div>
		<progress
			class="progress h-2 w-full progress-primary"
			value={practiceSession.seenIds.length}
			max={practiceSession.sessionStartTotal}
		></progress>
	</div>
{/if}

<!-- Main card -->
{#if currentWord === null && remaining === 0}
	<!-- All done! -->
	<div class="hero min-h-[50vh]">
		<div class="hero-content text-center">
			<div class="max-w-sm">
				<div class="mb-4 text-6xl">🎉</div>
				<h2 class="mb-2 text-2xl font-bold">
					{practiceSession.hsk ? `HSK ${practiceSession.hsk} complete!` : 'All words learned!'}
				</h2>
				<p class="mb-6 text-base-content/60">
					You've learned all {total} words in this set.
				</p>
				<div class="flex flex-wrap justify-center gap-2">
					<a href={resolve('/')} class="btn btn-primary">Back to Dashboard</a>
					{#if practiceSession.hsk && practiceSession.hsk < 6}
						<button class="btn btn-outline" onclick={() => setFilter(practiceSession.hsk! + 1)}>
							Try HSK {practiceSession.hsk + 1}
						</button>
					{/if}
				</div>
			</div>
		</div>
	</div>
{:else if currentWord === null}
	<!-- Session complete -->
	<div class="hero min-h-[50vh]">
		<div class="hero-content text-center">
			<div class="max-w-sm">
				<div class="mb-4 text-5xl">✓</div>
				<h2 class="mb-2 text-2xl font-bold">Session complete!</h2>
				<p class="mb-6 text-base-content/60">
					You went through all {practiceSession.seenIds.length} words. {remaining} still to learn - restart
					to practice them again.
				</p>
				<div class="flex flex-wrap justify-center gap-2">
					<button
						class="btn btn-primary"
						onclick={() => {
							practiceSession.wordId = null;
							const params = new SvelteURLSearchParams(new URL(page.url.href).searchParams);
							params.delete('exclude');
							params.delete('last');
							goto(`${resolve('/practice')}${buildPracticeSearch(params)}`, {
								replaceState: true,
								refreshAll: true
							});
						}}
					>
						Restart session
					</button>
					<a href={resolve('/')} class="btn btn-outline">Dashboard</a>
				</div>
			</div>
		</div>
	</div>
{:else if practiceSession.phase === 'input'}
	<!-- Practice card -->
	<div class="card relative mx-auto max-w-xl bg-base-100 shadow-lg">
		<button
			class="btn absolute top-3 right-3 btn-circle btn-ghost btn-sm"
			title={practiceSession.starred ? 'Unstar' : 'Star this word'}
			onclick={() => toggleStar(currentWord!.id)}
		>
			<Star
				size={18}
				class={practiceSession.starred ? 'fill-warning text-warning' : 'text-base-content/30'}
			/>
		</button>
		<div class="card-body gap-6 px-8 py-10">
			<!-- Word info badges -->
			<div class="flex gap-2">
				{#if currentWord.isNew}
					<span class="badge badge-info badge-sm">New</span>
				{:else if !practiceSession.hsk && currentWord.mistakeCount >= 3}
					<span class="badge badge-error badge-sm">Hard</span>
				{:else}
					<span class="badge {LEVEL_COLORS[currentWord.hskLevel - 1]} badge-sm">
						HSK {currentWord.hskLevel}
					</span>
				{/if}
			</div>

			<!-- English prompt -->
			<div class="text-center">
				<p class="mb-2 text-xs tracking-widest text-base-content/40 uppercase">
					Translate to pinyin
				</p>
				<p class="text-3xl leading-snug font-semibold">
					{practiceSession.shownEnglish ?? currentWord.english}
				</p>
			</div>

			<!-- Input form -->
			<form
				method="POST"
				action="?/answer"
				use:enhance={() => {
					submitting = true;
					return async ({ result: actionResult }) => {
						submitting = false;
						if (actionResult.type === 'success' && actionResult.data) {
							const wordResult = actionResult.data as WordResult;

							if (!wordResult.correct && practiceSession.aiCheck && wordResult.userAnswer.trim()) {
								practiceSession.phase = 'checking';
								try {
									const res = await fetch('/api/check-answer', {
										method: 'POST',
										headers: { 'Content-Type': 'application/json' },
										body: JSON.stringify({
											wordId: wordResult.word.id,
											hanzi: wordResult.word.hanzi,
											pinyinPlain: wordResult.word.pinyinPlain,
											english: wordResult.word.english,
											userAnswer: wordResult.userAnswer
										})
									});
									if (!res.ok) {
										// AI unavailable: fall back to the plain string comparison result
										await reportApiFailure('check-answer', res);
										throw new Error(`check-answer HTTP ${res.status}`);
									}
									const { valid, reason } = await res.json();
									if (valid === 0) {
										practiceSession.result = { ...wordResult, correct: true };
										practiceSession.aiCorrected = true;
										practiceSession.aiReason = null;
									} else {
										practiceSession.result = wordResult;
										practiceSession.aiCorrected = false;
										practiceSession.aiReason = reason ?? null;
									}
								} catch (err) {
									reportClientError('check-answer', err);
									practiceSession.result = wordResult;
									practiceSession.aiCorrected = false;
								}
							} else {
								practiceSession.result = wordResult;
							}

							practiceSession.starred =
								practiceSession.result?.word.starred ?? practiceSession.starred;
							practiceSession.phase = 'feedback';
						}
					};
				}}
			>
				<input type="hidden" name="wordId" value={currentWord.id} />

				<div class="flex flex-col gap-3">
					{#if !practiceSession.showVocab}
						<input
							bind:this={inputEl}
							bind:value={practiceSession.answer}
							name="answer"
							type="text"
							placeholder="Type pinyin without tones..."
							class="input-bordered input input-lg w-full text-center text-xl tracking-wide"
							autocomplete="off"
							autocorrect="off"
							autocapitalize="off"
							spellcheck="false"
							disabled={submitting}
						/>
					{/if}

					{#if !practiceSession.showVocab}
						<div class="flex gap-2">
							<button
								type="button"
								class="btn flex-1 gap-1 btn-ghost bg-base-200"
								onclick={() => (practiceSession.showVocab = true)}><Eye size={16} />Show</button
							>

							<button
								type="submit"
								class="btn flex-1 gap-1 btn-primary"
								disabled={!practiceSession.answer.trim() || submitting}
							>
								{#if submitting}
									<Loader size={16} class="animate-spin" />
								{:else}
									Check
									<ChevronRight size={16} />
								{/if}
							</button>
						</div>
					{/if}
					{#if practiceSession.loadError}
						<p class="text-center text-sm text-error">{practiceSession.loadError}</p>
					{/if}
				</div>
			</form>

			{#if practiceSession.showVocab}
				<div class="border-t border-base-200 pt-4">
					<div class="py-2 text-center">
						<div class="hanzi mb-3 text-6xl leading-none font-bold">{currentWord.hanzi}</div>
						<div class="text-lg font-medium tracking-widest text-primary">{currentWord.pinyin}</div>
						<div class="mt-1 text-sm text-base-content/60">
							{practiceSession.shownEnglish ?? currentWord.english}
						</div>
					</div>

					{#if practiceSession.explanation}
						<div
							class="explanation-md mt-3 rounded-xl bg-base-200 px-4 py-3 text-sm leading-relaxed text-base-content/80"
						>
							<!-- eslint-disable-next-line svelte/no-at-html-tags -->
							{@html parseExplanation(practiceSession.explanation, currentWord)}
						</div>
					{/if}

					<div class="mt-3 flex justify-center gap-2">
						<button class="btn gap-2 btn-outline btn-sm" onclick={explain} disabled={explaining}>
							{#if explaining}
								<Loader size={14} class="animate-spin" />
								Explaining...
							{:else}
								<Sparkles size={14} />
								Explain
							{/if}
						</button>
						<button
							class="btn gap-2 btn-outline btn-sm {practiceSession.repaired ? 'btn-success' : ''}"
							onclick={repair}
							disabled={practiceSession.repairing}
						>
							{#if practiceSession.repairing}
								<Loader size={14} class="animate-spin" />
								Repairing...
							{:else if practiceSession.repaired}
								<Wrench size={14} />
								Repaired!
							{:else}
								<Wrench size={14} />
								Repair flashcard
							{/if}
						</button>
					</div>
					{#if practiceSession.repairError}
						<p class="mt-2 text-center text-sm text-error">{practiceSession.repairError}</p>
					{/if}

					<button class="btn mt-3 w-full gap-2 btn-primary" onclick={next} disabled={loading}>
						{#if loading}
							<Loader size={16} class="animate-spin" />
							Loading...
						{:else}
							Next word
							<ChevronRight size={16} />
						{/if}
					</button>
					{#if practiceSession.loadError}
						<p class="mt-2 text-center text-sm text-error">{practiceSession.loadError}</p>
					{/if}
				</div>
			{/if}

			{#if maskedExampleSentences}
				{@render hint(maskedExampleSentences)}
			{/if}
		</div>
	</div>
{:else if practiceSession.phase === 'checking'}
	<!-- AI checking phase -->
	<div class="card mx-auto max-w-xl bg-base-100 shadow-lg">
		<div class="card-body items-center gap-3 py-16">
			<Loader size={28} class="animate-spin text-primary" />
			<p class="text-sm text-base-content/50">AI is checking your answer...</p>
		</div>
	</div>
{:else if practiceSession.phase === 'feedback' && practiceSession.result}
	<!-- Feedback card -->
	<div
		class="card relative mx-auto max-w-xl border-2 shadow-lg {practiceSession.result.correct
			? 'border-success/30 bg-success/10'
			: 'border-error/30 bg-error/10'}"
	>
		<button
			class="btn absolute top-3 right-3 btn-circle btn-ghost btn-sm"
			title={practiceSession.starred ? 'Unstar' : 'Star this word'}
			onclick={() => toggleStar(practiceSession.result!.word.id)}
		>
			<Star
				size={18}
				class={practiceSession.starred ? 'fill-warning text-warning' : 'text-base-content/30'}
			/>
		</button>
		<div class="card-body gap-5 px-8 py-10">
			<!-- Result banner -->
			<div
				class="flex items-center gap-2 text-lg font-bold {practiceSession.result.correct
					? 'text-success'
					: 'text-error'}"
			>
				{#if practiceSession.result.correct}
					<CheckCircle size={24} />
					Correct!
				{:else}
					<XCircle size={24} />
					Incorrect
				{/if}
			</div>

			{#if practiceSession.result.correct && practiceSession.aiCorrected}
				<div class="rounded-xl bg-base-100 px-4 py-3 text-center text-sm text-base-content/60">
					You typed:
					<span class="ml-1 font-mono text-base-content/80"
						>{practiceSession.result.userAnswer}</span
					>
				</div>
			{/if}

			<!-- Hanzi (big reveal) -->
			<div class="py-2 text-center">
				<div class="hanzi mb-3 text-7xl leading-none font-bold">
					{practiceSession.result.word.hanzi}
				</div>
				<div class="text-xl font-medium tracking-widest text-primary">
					{practiceSession.result.word.pinyin}
				</div>
				<div class="mt-1 text-base-content/60">{practiceSession.result.word.english}</div>
			</div>

			<!-- If wrong: show what they typed + Explain button -->
			{#if !practiceSession.result.correct}
				<div class="rounded-xl bg-base-100 px-4 py-3 text-center text-sm">
					<span class="text-base-content/50">You typed:</span>
					<span class="ml-2 font-mono text-error"
						>{practiceSession.result.userAnswer || '(empty)'}</span
					>
					<span class="mx-2 text-base-content/50">·</span>
					<span class="text-base-content/50">Correct:</span>
					<span class="ml-2 font-mono text-success">{practiceSession.result.word.pinyinPlain}</span>
					{#if practiceSession.aiReason}
						<div class="mt-2 text-base-content/50 italic">{practiceSession.aiReason}</div>
					{/if}
				</div>

				{#if practiceSession.explanation}
					<div
						class="explanation-md rounded-xl bg-base-100 px-4 py-3 text-sm leading-relaxed text-base-content/80"
					>
						<!-- eslint-disable-next-line svelte/no-at-html-tags -->
						{@html parseExplanation(practiceSession.explanation, practiceSession.result.word)}
					</div>
				{/if}

				<div class="flex justify-center gap-2">
					<button class="btn gap-2 btn-outline btn-sm" onclick={explain} disabled={explaining}>
						{#if explaining}
							<Loader size={14} class="animate-spin" />
							Explaining...
						{:else}
							<Sparkles size={14} />
							Explain
						{/if}
					</button>
					<button
						class="btn gap-2 btn-outline btn-sm {practiceSession.repaired ? 'btn-success' : ''}"
						onclick={repair}
						disabled={practiceSession.repairing}
					>
						{#if practiceSession.repairing}
							<Loader size={14} class="animate-spin" />
							Repairing...
						{:else if practiceSession.repaired}
							<Wrench size={14} />
							Repaired!
						{:else}
							<Wrench size={14} />
							Repair flashcard
						{/if}
					</button>
				</div>
				{#if practiceSession.repairError}
					<p class="text-center text-sm text-error">{practiceSession.repairError}</p>
				{/if}
			{/if}

			<!-- Badges -->
			<div class="flex justify-center gap-2">
				{#if practiceSession.result.word.isNew}
					<span class="badge badge-info badge-sm">New</span>
				{:else if !practiceSession.hsk && practiceSession.result.word.mistakeCount >= 3}
					<span class="badge badge-error badge-sm">Hard</span>
				{:else}
					<span class="badge {LEVEL_COLORS[practiceSession.result.word.hskLevel - 1]} badge-sm">
						HSK {practiceSession.result.word.hskLevel}
					</span>
				{/if}
			</div>

			<button class="btn gap-2 btn-primary" onclick={next} disabled={loading}>
				{#if loading}
					<Loader size={16} class="animate-spin" />
					Loading...
				{:else}
					Next word
					<ChevronRight size={16} />
				{/if}
			</button>
			{#if practiceSession.loadError}
				<p class="text-center text-sm text-error">{practiceSession.loadError}</p>
			{/if}

			<!-- The answer is already revealed here, so the sentences are shown unmasked -->
			{#if !practiceSession.result.correct && practiceSession.result.word.exampleSentences}
				{@render hint(practiceSession.result.word.exampleSentences)}
			{/if}
		</div>
	</div>
{/if}
