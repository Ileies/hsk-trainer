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

	let total = $derived(data.totalWords.toLocaleString('en'));
	let largest = $derived(Math.max(...data.levels.map((level) => level.total)));
	let description = $derived(
		`Learn the ${total} words of the HSK exam for free: see a word in English and type how it sounds in Chinese. With stories that turn from English into Chinese. Try it without an account.`
	);
</script>

<svelte:head>
	<title>HSK Trainer: learn Chinese by typing it, for free</title>
	<meta name="description" content={description} />
	<meta property="og:title" content="HSK Trainer" />
	<meta property="og:description" content={description} />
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
				You see <em>tea</em>, you type <em>cha</em>. That is how HSK Trainer takes you through the {total}
				words of the HSK, the Chinese proficiency exam. It is free, and there are no ads.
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
				<h2 class="section-title">Stories start in English and end in Chinese</h2>
				<p class="section-text">
					Every word you know replaces its English counterpart: first by its sound, later by its
					characters. So you always understand the story. Move the slider, or tap a word.
				</p>
				<StoryDemo {...data.story} />
				<p class="mt-8 max-w-2xl text-base-content/80">
					There are {data.storyCount} stories, from three-minute jokes for beginners to a mystery in six
					chapters. Each one ends with questions about the plot and a review of its words.
				</p>
			</div>
		</section>
	{/if}

	<section id="map" class="bg-base-100 py-16 md:py-24">
		<div class="mx-auto max-w-6xl px-4 md:px-6">
			<h2 class="section-title">A computer is an electric brain</h2>
			<p class="section-text">
				And a movie is electric shadows. Chinese builds its words from parts that come back, here
				<span lang="zh-CN" class="hanzi">电</span>, electricity. The word map shows which words
				share a part, so a new one often looks familiar. Click a word to follow the lines.
			</p>
			<AppWindow page="/map" class="h-[36rem]">
				<MapCanvas words={data.mapWords} preview={{ totalWords: data.totalWords, focus: '电脑' }} />
			</AppWindow>
		</div>
	</section>

	<section class="bg-base-200 py-16 md:py-24">
		<div class="mx-auto max-w-6xl px-4 md:px-6">
			<h2 class="section-title">Typos are forgiven, mistakes explained</h2>
			<p class="section-text">
				A slip of the finger still counts as correct. When you really did not know a word, ask for
				an explanation: an AI writes it for exactly what you typed.
			</p>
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
							<strong>Jī</strong> on its own means machine, so you had the second half. An airplane
							is a flying machine: <strong>fēi</strong> (to fly) + <strong>jī</strong> (machine). The
							same jī is in shǒu jī, the hand machine: a mobile phone.
						</p>
					</div>
				</FlashCard>
			</div>
		</div>
	</section>

	<section id="levels" class="bg-base-100 py-16 md:py-24">
		<div class="mx-auto max-w-6xl px-4 md:px-6">
			<h2 class="section-title">Six levels, {total} words</h2>
			<p class="section-text">
				Each level has about as many words as all the levels before it together. Start with the one
				that fits you and change it whenever you like.
			</p>
			<ol class="space-y-5">
				{#each data.levels as { level, total: words, samples } (level)}
					<li
						class="grid grid-cols-[4rem_1fr] items-center gap-x-4 gap-y-1 lg:grid-cols-[4rem_1fr_22rem]"
					>
						<span class="text-xl font-bold">HSK {level}</span>
						<span class="flex items-center gap-3">
							<span
								class="h-5 min-w-1 rounded-r bg-brand"
								style:width="calc((100% - 4rem) * {words / largest})"
							></span>
							<span>{words.toLocaleString('en')}</span>
						</span>
						<span class="col-start-2 flex flex-wrap gap-x-5 lg:col-start-3">
							{#each samples.slice(0, 3) as { hanzi, english } (hanzi)}
								<span class="whitespace-nowrap">
									<span lang="zh-CN" class="hanzi text-xl">{hanzi}</span>
									<span class="text-sm text-base-content/80">{english.split(', ')[0]}</span>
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
			<div class="sheet divide-y divide-base-300">
				{@render question(
					'What does it cost?',
					'Nothing. There is no paid version, no trial that runs out and no ads. HSK Trainer is a private project, and its source code is on GitHub.'
				)}
				{@render question(
					'What do I learn, and what not?',
					'Words: what they mean, how they sound, and in the stories also how to recognize their characters. You type everything on your normal keyboard. The app does not teach you to write characters by hand, and it has no grammar lessons.'
				)}
				{@render question(
					'Do I need to know any Chinese?',
					'No. HSK 1 starts with everyday words like tea and cat. Pinyin is Chinese spelled with Latin letters, and you type it without the tone marks.'
				)}
				{@render question(
					'How do I sign up?',
					`Type your email address and click the link we send you. That is all: no password and no profile.${data.rizinos ? ' If you have a RizinOS account, you can use that instead.' : ''}`
				)}
				{@render question(
					'Which HSK lists are these?',
					'The ones with six levels, also known as HSK 2.0. The newer lists with nine levels are organized differently.'
				)}
				{@render question(
					'What is stored about me?',
					'Your email address, your progress and the explanations you asked for. When the AI checks or explains an answer, the word and what you typed are sent to OpenAI, but not your email address.'
				)}
				{@render question(
					'Does it work on a phone?',
					'Yes, in the browser. There is nothing to install, and your progress is the same on every device.'
				)}
			</div>
		</div>
	</section>
</main>

<section id="start" class="cover py-16 text-white md:py-24">
	<div class="mx-auto max-w-6xl px-4 md:px-6">
		<h2 class="section-title mb-8">Start now, it is free</h2>
		<SignupForm rizinos={data.rizinos} />
	</div>
</section>

<footer class="bg-base-100">
	<div
		class="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-8 md:px-6"
	>
		<Logo />
		<nav class="flex gap-6 text-sm" aria-label="Footer">
			<a href={resolve('/login')} class="underline-offset-4 hover:underline">Sign in</a>
			<a
				href={REPOSITORY}
				target="_blank"
				rel="noopener noreferrer"
				class="underline-offset-4 hover:underline">Source code on GitHub</a
			>
		</nav>
	</div>
</footer>

{#snippet question(title: string, answer: string)}
	<details class="group px-5 sm:px-8">
		<summary
			class="flex cursor-pointer list-none items-center justify-between gap-4 py-4 text-xl font-bold"
		>
			{title}
			<span
				class="text-2xl leading-none font-normal text-brand transition-transform group-open:rotate-45 motion-reduce:transition-none"
				aria-hidden="true">+</span
			>
		</summary>
		<p class="max-w-2xl pb-5">{answer}</p>
	</details>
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
