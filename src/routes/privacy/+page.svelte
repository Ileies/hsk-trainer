<!--
	Describes what the app does today. Update it, including the date, together with any change to what
	is stored (schema.ts), sent (openai.ts, email.ts, rizinos.ts) or kept in the browser. The seven
	days come from the nginx logrotate rule in the NixOS config of the server.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import Logo from '#lib/components/Logo.svelte';

	let { data } = $props();

	const CONTACT = 'admin@ileies.de';
</script>

<svelte:head>
	<title>Privacy - HSK Trainer</title>
	<meta name="description" content="What HSK Trainer stores about you and who else gets it." />
</svelte:head>

{#snippet contact()}
	<a href="mailto:{CONTACT}" class="link">{CONTACT}</a>
{/snippet}

{#if data.user}
	{@render policy()}
{:else}
	<header class="border-b border-base-300 bg-base-100">
		<div class="mx-auto max-w-6xl px-4 py-4 md:px-6">
			<a href={resolve('/')} class="inline-block"><Logo /></a>
		</div>
	</header>
	<main class="px-4 py-8 md:py-12">{@render policy()}</main>
{/if}

{#snippet policy()}
	<article class="policy mx-auto max-w-2xl">
		<h1 class="page-title">Privacy</h1>
		<p class="mt-2 text-sm text-base-content/75">Updated on December 29, 2026</p>

		<h2>Who is responsible</h2>
		<p>Elias Klassen, {@render contact()}</p>

		<h2>What is stored</h2>
		<ul>
			<li>Your email address and when you signed up.</li>
			<li>Your progress: the words you know, your stars and mistakes, the stories you read.</li>
			<li>
				The explanations you asked for, with the answer you typed. Somebody who types the same
				answer gets the same explanation, but does not see that it was yours.
			</li>
			<li>
				The stories you write. Drafts are only for you and me. Everybody who is signed in can read a
				story you publish, with the pen name you choose, but not your email address.
			</li>
			<li>Your sign-ins, and the ID of your RizinOS account if you connect one.</li>
		</ul>
		<p>
			All of this is on a server I run myself, until you ask me to delete it. You can delete your
			progress on the account page and your stories where you edit them.
		</p>

		<h2>Who else gets data</h2>
		<ul>
			<li>
				<strong>OpenAI</strong> in the USA. When the AI checks or explains an answer, it gets the
				word and what you typed. When you ask about a story, it gets your question and the sentences
				around it. When you let the AI link a story you write, it gets the sentences of that story.
				It does not get your email address. Turn off "Forgive typos" to stop the checks.
				<a
					href="https://openai.com/policies/privacy-policy"
					target="_blank"
					rel="noopener noreferrer"
					class="link">Privacy policy of OpenAI</a
				>
			</li>
			<li><strong>My email provider</strong> delivers the emails you sign in with.</li>
			<li>
				<strong>RizinOS</strong>, only if you sign in with it. It learns that you use HSK Trainer.
				<a href="https://rizinos.com/privacy" target="_blank" rel="noopener noreferrer" class="link"
					>Privacy policy of RizinOS</a
				>
			</li>
		</ul>

		<h2>Cookies</h2>
		<p>
			One cookie keeps you signed in for 30 days. Signing in with RizinOS needs a second one for 30
			minutes. Your settings stay in your browser. There is no tracking and no advertising.
		</p>

		<h2>Server logs</h2>
		<p>
			The web server records your IP address, the page, the time and your browser, to keep the
			service running and secure. These logs are deleted after 7 days. The app's own log has your
			user number and the page, but no IP address.
		</p>

		<h2>Legal basis</h2>
		<p>
			Account, progress, stories and AI features: Art. 6(1)(b) GDPR, because they are the service
			you signed up for. Server logs: Art. 6(1)(f) GDPR, the legitimate interest in a secure server.
		</p>

		<h2>Your rights</h2>
		<p>
			You can get a copy of your data, have it corrected, restricted or deleted, and object to its
			use. Write to {@render contact()}. You can also complain to a data protection authority.
		</p>
	</article>
{/snippet}

<style>
	.policy h2 {
		margin-top: 2rem;
		margin-bottom: 0.4rem;
		font-size: var(--text-xl);
		line-height: 1.3;
		font-weight: 700;
	}

	.policy ul {
		padding-left: 1.25rem;
		list-style: disc;
	}

	.policy li {
		margin-bottom: 0.4rem;
	}

	.policy ul + p {
		margin-top: 0.75rem;
	}
</style>
