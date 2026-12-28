<script lang="ts">
	import { resolve } from '$app/paths';
	import AppWindow from '#lib/components/landing/AppWindow.svelte';
	import PracticeDemo from '#lib/components/landing/PracticeDemo.svelte';
	import SignupForm from '#lib/components/landing/SignupForm.svelte';
	import StoryDemo from '#lib/components/landing/StoryDemo.svelte';
	import Logo from '#lib/components/Logo.svelte';
	import FlashCard from '#lib/components/practice/FlashCard.svelte';
	import MapCanvas from '#lib/MapCanvas.svelte';
	import type { PageData } from './$types';

	let { data }: { data: NonNullable<PageData['landing']> } = $props();

	const REPOSITORY = 'https://github.com/Ileies/hsk-trainer';

	const DESCRIPTION =
		'Learn Chinese words by typing them. You see the English, you type the pinyin. Level 1 has only 150 words. Free.';
</script>

<svelte:head>
	<title>HSK Trainer: learn Chinese by typing it</title>
	<meta name="description" content={DESCRIPTION} />
	<meta property="og:title" content="HSK Trainer" />
	<meta property="og:description" content={DESCRIPTION} />
	<meta property="og:type" content="website" />
	<meta property="og:url" content="https://hsk-trainer.ileies.de/" />
	<meta property="og:image" content="https://hsk-trainer.ileies.de/logo.png" />
	<link rel="canonical" href="https://hsk-trainer.ileies.de/" />
	<meta name="theme-color" content="#c9151e" />
</svelte:head>

<div class="cover text-white">
	<header class="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 md:px-6">
		<Logo onRed />
		<nav class="flex items-center gap-1 font-bold" aria-label="Main">
			<a href="#stories" class="hidden rounded-lg px-3 py-2 hover:bg-white/15 md:block">Stories</a>
			<a href="#map" class="hidden rounded-lg px-3 py-2 hover:bg-white/15 md:block">Word map</a>
			<a href="#levels" class="hidden rounded-lg px-3 py-2 hover:bg-white/15 md:block">Levels</a>
			<a href="#questions" class="hidden rounded-lg px-3 py-2 hover:bg-white/15 md:block"
				>Questions</a
			>
			<a
				href={resolve('/login')}
				class="btn ml-2 border-white/70 text-white btn-ghost hover:bg-white/15">Sign in</a
			>
		</nav>
	</header>

	<div
		class="mx-auto grid max-w-6xl gap-12 px-4 pt-8 pb-14 md:px-6 lg:grid-cols-[1fr_35rem] lg:gap-14 lg:pt-12 lg:pb-20"
	>
		<div class="lg:pt-10">
			<h1 class="text-5xl leading-[0.98] font-extrabold tracking-tight sm:text-7xl">
				Learn Chinese by typing it
			</h1>
			<p class="mt-6 mb-8 max-w-lg text-xl leading-relaxed">
				You see <em>tea</em>, you type <em>cha</em>. Level 1 has only 150 words. That takes about a
				month at 10 minutes a day.
			</p>
			<SignupForm rizinos={data.rizinos} />
		</div>
		<PracticeDemo levels={data.levels} />
	</div>
</div>

<main>
	{#if data.story}
		<section id="stories" class="bg-base-200 py-16 md:py-24">
			<div class="mx-auto max-w-6xl px-4 md:px-6">
				<h2 class="section-title mb-10">Stories start in English and end in Chinese</h2>
				<StoryDemo {...data.story} />
			</div>
		</section>
	{/if}

	<section id="map" class="bg-base-100 py-16 md:py-24">
		<div class="mx-auto max-w-6xl px-4 md:px-6">
			<h2 class="section-title">A computer is an electric brain</h2>
			<p class="section-text">The word map connects words that share a character.</p>
			<AppWindow page="/map" class="h-[36rem]">
				<MapCanvas words={data.mapWords} preview={{ focus: '电脑' }} />
			</AppWindow>
		</div>
	</section>

	<section class="bg-base-200 py-16 md:py-24">
		<div class="mx-auto max-w-6xl px-4 md:px-6">
			<h2 class="section-title">Typos count as correct</h2>
			<p class="section-text">If the word is wrong, an AI can explain why.</p>
			<div class="grid items-start gap-4 lg:grid-cols-2">
				<FlashCard
					word={{ hanzi: '朋友', pinyin: 'péng you', hskLevel: 1 }}
					english="friend"
					outcome="typo"
					typed="pemg you"
				/>
				<FlashCard
					word={{ hanzi: '飞机', pinyin: 'fēi jī', hskLevel: 1 }}
					english="airplane, aircraft"
					outcome="wrong"
					typed="ji"
				>
					<div class="explanation-md mt-4 border-l-4 border-base-300 pl-4">
						<p>
							<strong>Jī</strong> only means machine. An airplane is a flying machine:
							<strong>fēi</strong> (to fly) + <strong>jī</strong>.
						</p>
					</div>
				</FlashCard>
			</div>
		</div>
	</section>

	<section id="levels" class="bg-base-100 py-16 md:py-24">
		<div class="mx-auto max-w-6xl px-4 md:px-6">
			<h2 class="section-title mb-10">Six levels</h2>
			<ol class="divide-y divide-base-300 border-y border-base-300">
				{#each data.levels as { level, total, samples } (level)}
					<li
						class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-4 md:flex-nowrap"
					>
						<span class="w-20 shrink-0 text-xl font-bold">HSK {level}</span>
						<span class="text-sm text-base-content/75 md:order-last">
							{total.toLocaleString('en')} new words
						</span>
						<span class="flex w-full flex-wrap gap-x-6 gap-y-1 md:w-auto md:flex-1">
							{#each samples.slice(0, 3) as { hanzi, english } (hanzi)}
								<span class="whitespace-nowrap md:w-44">
									<span lang="zh-CN" class="hanzi text-2xl">{hanzi}</span>
									{english.split(', ')[0]}
								</span>
							{/each}
						</span>
					</li>
				{/each}
			</ol>
		</div>
	</section>

	<section id="questions" class="bg-base-200 py-16 md:py-24">
		<div class="mx-auto max-w-6xl gap-14 px-4 md:px-6 lg:grid lg:grid-cols-[20rem_1fr]">
			<h2 class="section-title mb-6!">Questions</h2>
			<dl class="sheet divide-y divide-base-300">
				{@render question(
					'What is pinyin?',
					'Chinese in Latin letters. You type it without tone marks.'
				)}
				{@render question('Do I learn handwriting or grammar?', 'No, only words.')}
				{@render question(
					'What is the HSK?',
					'The official Chinese exams for foreigners. The words here are from HSK 2.0, which has six levels.'
				)}
				{@render question(
					'What happens to my data?',
					'We store your email address, your progress and your AI explanations. Text for the AI goes to OpenAI, without your address.'
				)}
			</dl>
		</div>
	</section>
</main>

<section id="start" class="cover py-16 text-white md:py-24">
	<div class="mx-auto max-w-6xl px-4 md:px-6">
		<h2 class="section-title mb-8">Start learning</h2>
		<SignupForm rizinos={data.rizinos} />
	</div>
</section>

<footer class="bg-base-100">
	<div
		class="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-8 md:px-6"
	>
		<Logo />
		<nav class="flex items-center gap-3" aria-label="Footer">
			<a href={resolve('/privacy')} class="p-2 underline-offset-4 hover:underline">Privacy</a>
			<a
				href={REPOSITORY}
				target="_blank"
				rel="noopener noreferrer"
				class="btn btn-circle btn-ghost"
				aria-label="Source code on GitHub"
				title="Source code on GitHub"
			>
				<!-- Lucide has no logos -->
				<svg viewBox="0 0 16 16" class="size-6" fill="currentColor" aria-hidden="true">
					<path
						d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8z"
					/>
				</svg>
			</a>
		</nav>
	</div>
</footer>

{#snippet question(title: string, answer: string)}
	<div class="px-5 py-4 sm:px-8">
		<dt class="text-xl font-bold">{title}</dt>
		<dd class="mt-1 max-w-2xl">{answer}</dd>
	</div>
{/snippet}

<style>
	/* The red cover of an exercise book, with the squares of its pages pressed into it */
	.cover {
		background-color: var(--color-brand);
		background-image:
			linear-gradient(rgb(255 255 255 / 0.09) 1px, transparent 1px),
			linear-gradient(90deg, rgb(255 255 255 / 0.09) 1px, transparent 1px);
		background-size: 6rem 6rem;
		background-position: center top;
	}

	.section-title {
		max-width: 44rem;
		font-size: clamp(2.1rem, 4.5vw, 3.25rem);
		line-height: 1.03;
		font-weight: 800;
		letter-spacing: -0.02em;
	}

	.section-text {
		max-width: 42rem;
		margin-top: 0.9rem;
		margin-bottom: 2.5rem;
		font-size: var(--text-lg);
		line-height: 1.6;
	}
</style>
