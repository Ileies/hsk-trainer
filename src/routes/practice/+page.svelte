<script lang="ts">
	import type { PageData, SubmitFunction } from './$types';
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { LoaderCircle, Sparkles, Wrench } from '@lucide/svelte';
	import { tick, untrack } from 'svelte';
	import { SvelteURLSearchParams } from 'svelte/reactivity';
	import HanziWord from '#lib/components/HanziWord.svelte';
	import AnswerInput from '#lib/components/practice/AnswerInput.svelte';
	import FlashCard from '#lib/components/practice/FlashCard.svelte';
	import SessionBar from '#lib/components/practice/SessionBar.svelte';
	import StarButton from '#lib/components/StarButton.svelte';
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
	/** False on the server and until the session has taken over the data */
	let ready = $state(false);
	let loading = $state(false);
	let submitting = $state(false);
	let inputEl: AnswerInput | undefined = $state();
	let nextButton: HTMLButtonElement | undefined = $state();

	// Read-only derived aliases so the template doesn't need to change much
	const currentWord = $derived(practiceSession.word);
	const remaining = $derived(practiceSession.remaining);
	const total = $derived(practiceSession.total);
	const explaining = $derived(practiceSession.explainRun !== null);

	/** How the card was answered, null while it is still a question */
	const outcome = $derived.by(() => {
		if (practiceSession.phase === 'feedback' && practiceSession.result) {
			if (!practiceSession.result.correct) return 'wrong';
			return practiceSession.aiCorrected ? 'typo' : 'correct';
		}
		return practiceSession.showVocab ? 'shown' : null;
	});
	/** From the first answer to the last word. The level cannot be changed in between. */
	const running = $derived(
		currentWord !== null &&
			(practiceSession.seenIds.length > 0 ||
				submitting ||
				practiceSession.phase === 'checking' ||
				outcome !== null)
	);
	/** A repaired translation replaces the one of the card */
	const english = $derived(
		practiceSession.result?.word.english ?? practiceSession.shownEnglish ?? currentWord?.english
	);
	const exampleSentences = $derived(
		practiceSession.result?.word.exampleSentences ?? currentWord?.exampleSentences
	);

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
			(serverHsk !== null && untrack(() => practiceSession.hsk) !== serverHsk) ||
			(data.allLevels && untrack(() => practiceSession.hsk) !== null);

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
		ready = true;
	});

	$effect(() => {
		if (practiceSession.phase === 'input' && inputEl) {
			inputEl.focus();
		}
	});

	// Enter goes on to the next word
	$effect(() => {
		if (outcome) nextButton?.focus({ preventScroll: true });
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
		// A focused button or link handles the key itself
		if ((e.target as HTMLElement).closest('a, button, input, summary')) return;
		if (e.key === 'Enter' && !e.repeat && outcome && !loading) {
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

	function restart() {
		practiceSession.wordId = null;
		const params = new SvelteURLSearchParams(new URL(page.url.href).searchParams);
		params.delete('exclude');
		params.delete('last');
		goto(`${resolve('/practice')}${buildPracticeSearch(params)}`, {
			replaceState: true,
			refreshAll: true
		});
	}

	const submitAnswer: SubmitFunction = () => {
		submitting = true;
		practiceSession.loadError = null;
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

				practiceSession.starred = practiceSession.result?.word.starred ?? practiceSession.starred;
				practiceSession.phase = 'feedback';
			} else {
				practiceSession.loadError = 'Your answer could not be checked. Please try again.';
			}
		};
	};
</script>

<svelte:window onkeydown={handleKeydown} />
<svelte:head
	><title>Practice{practiceSession.hsk ? ` HSK ${practiceSession.hsk}` : ''} - HSK Trainer</title
	></svelte:head
>

<div class="mx-auto max-w-2xl">
	<h1 class="sr-only">Practice</h1>

	<SessionBar
		level={ready ? practiceSession.hsk : data.hsk}
		onlevel={running ? undefined : setFilter}
		forgiveTypos={practiceSession.aiCheck}
		onforgive={toggleAiCheck}
		total={practiceSession.sessionStartTotal}
		done={practiceSession.seenIds.length}
	/>

	{#if !ready}
		<div class="sheet min-h-96" aria-busy="true"></div>
	{:else if currentWord === null}
		{@const finished = remaining === 0}
		<div class="sheet flex flex-col items-center px-6 py-12 text-center">
			<!-- "Excellent" and "done" -->
			{#if finished}
				<HanziWord hanzi="太棒了" pinyin="tài bàng le" size="5rem" animate />
			{:else}
				<HanziWord hanzi="完成" pinyin="wán chéng" size="5rem" animate />
			{/if}
			<h2 class="page-title mt-6">
				{#if !finished}
					Session complete
				{:else if practiceSession.hsk}
					HSK {practiceSession.hsk} complete
				{:else}
					You know every word
				{/if}
			</h2>
			<p class="mt-2 text-base-content/80">
				{#if finished}
					You learned all {total.toLocaleString('en')} words in this set.
				{:else}
					You went through {practiceSession.seenIds.length}
					{practiceSession.seenIds.length === 1 ? 'word' : 'words'}, and {remaining} are still to learn.
				{/if}
			</p>
			<div class="mt-6 flex flex-wrap justify-center gap-2">
				{#if !finished}
					<button type="button" class="btn btn-primary" onclick={restart}
						>Practice them again</button
					>
				{:else if practiceSession.hsk && practiceSession.hsk < 6}
					{@const nextLevel = practiceSession.hsk + 1}
					<button type="button" class="btn btn-primary" onclick={() => setFilter(nextLevel)}>
						Go on with HSK {nextLevel}
					</button>
				{/if}
				<a href={resolve('/')} class="btn">Home</a>
			</div>
		</div>
	{:else}
		<FlashCard
			word={currentWord}
			english={english ?? currentWord.english}
			note={currentWord.isNew
				? 'new word'
				: currentWord.mistakeCount >= 3
					? `${currentWord.mistakeCount} mistakes so far`
					: undefined}
			{outcome}
			typed={practiceSession.result?.userAnswer}
			reason={practiceSession.aiReason}
			promptId="prompt"
		>
			{#snippet corner()}
				<StarButton starred={practiceSession.starred} onclick={() => toggleStar(currentWord.id)} />
			{/snippet}

			{#snippet question()}
				<form method="POST" action="?/answer" use:enhance={submitAnswer}>
					<input type="hidden" name="wordId" value={currentWord.id} />
					<AnswerInput
						bind:this={inputEl}
						bind:value={practiceSession.answer}
						busy={submitting || practiceSession.phase === 'checking'}
						promptId="prompt"
					/>
				</form>

				<div class="mt-2 flex min-h-9 flex-wrap items-center gap-1">
					{#if practiceSession.phase === 'checking'}
						<p class="px-3 text-sm text-base-content/75" role="status">
							Looking whether that is only a typo...
						</p>
					{:else}
						<button
							type="button"
							class="btn btn-ghost btn-sm"
							onclick={() => (practiceSession.showVocab = true)}>I don't know</button
						>
						{#if maskedExampleSentences}
							<button
								type="button"
								class="btn btn-ghost btn-sm"
								aria-expanded={practiceSession.showHint}
								onclick={() => (practiceSession.showHint = !practiceSession.showHint)}
							>
								{practiceSession.showHint ? 'Hide the hint' : 'Give me a hint'}
							</button>
						{/if}
					{/if}
				</div>

				{#if practiceSession.showHint && maskedExampleSentences}
					{@render sentences(maskedExampleSentences)}
				{/if}
			{/snippet}

			{#if practiceSession.explanation}
				<div class="explanation-md mt-4 border-l-4 border-base-300 pl-4">
					<!-- eslint-disable-next-line svelte/no-at-html-tags -->
					{@html parseExplanation(practiceSession.explanation, currentWord)}
				</div>
			{/if}

			<div class="mt-5 flex flex-wrap items-center gap-2">
				<button
					type="button"
					bind:this={nextButton}
					class="btn min-w-36 btn-primary btn-lg"
					onclick={next}
					disabled={loading}
				>
					{loading ? 'Loading...' : 'Next word'}
				</button>
				{#if outcome === 'wrong' || outcome === 'shown'}
					<button
						type="button"
						class="btn btn-ghost btn-lg"
						onclick={explain}
						disabled={explaining}
					>
						{#if explaining}
							<LoaderCircle size={18} class="animate-spin" /> Explaining...
						{:else}
							<Sparkles size={18} />
							{practiceSession.explanation ? 'Explain again' : 'Explain it'}
						{/if}
					</button>
				{/if}
				{#if data.isAdmin}
					<button
						type="button"
						class="btn btn-ghost btn-sm"
						onclick={repair}
						disabled={practiceSession.repairing}
					>
						<Wrench size={16} />
						{practiceSession.repairing
							? 'Repairing...'
							: practiceSession.repaired
								? 'Repaired'
								: 'Repair translation'}
					</button>
				{/if}
			</div>
			{#if practiceSession.repairError}
				<p class="mt-2 text-sm text-brand" role="alert">{practiceSession.repairError}</p>
			{/if}

			<!-- The answer is known now, so nothing is hidden in them -->
			{#if exampleSentences && (outcome === 'wrong' || outcome === 'shown')}
				{@render sentences(exampleSentences)}
			{/if}
		</FlashCard>

		{#if practiceSession.loadError}
			<p class="mt-3 text-brand" role="alert">{practiceSession.loadError}</p>
		{/if}
	{/if}
</div>

{#snippet sentences(text: string)}
	<div class="mt-5 border-t border-base-300 pt-4">
		<p class="leading-relaxed whitespace-pre-line text-base-content/80">{text}</p>
		{#if data.isAdmin}
			<button
				type="button"
				class="btn mt-2 btn-ghost btn-sm"
				title="Replace these sentences with new ones"
				onclick={fixHint}
				disabled={fixingHint}
			>
				<Wrench size={16} />
				{fixingHint ? 'Writing new sentences...' : 'Replace sentences'}
			</button>
			{#if practiceSession.hintError}
				<p class="mt-1 text-sm text-brand" role="alert">{practiceSession.hintError}</p>
			{/if}
		{/if}
	</div>
{/snippet}
