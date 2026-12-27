<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { ArrowLeft } from '@lucide/svelte';
	import HanziWord from '#lib/components/HanziWord.svelte';
	import Logo from '#lib/components/Logo.svelte';
	import type { ActionData, PageData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();

	/** The form that is waiting for the server */
	let pending = $state<'send' | 'pin' | 'resend' | null>(null);

	const track = (name: NonNullable<typeof pending>) => () => {
		pending = name;
		return async ({ update }: { update: () => Promise<void> }) => {
			await update();
			pending = null;
		};
	};
</script>

<svelte:head>
	<title>Sign in - HSK Trainer</title>
	<meta
		name="description"
		content="Sign in to HSK Trainer with your email address. It is free, there is no password, and a new account needs nothing else."
	/>
</svelte:head>

{#snippet problem(text: string)}
	<p class="mb-4 border-l-4 border-brand bg-brand/5 px-4 py-3" role="alert">{text}</p>
{/snippet}

<div class="flex min-h-dvh flex-col lg:grid lg:grid-cols-[2fr_3fr]">
	<div
		class="flex flex-col gap-6 bg-brand px-4 py-5 text-white sm:px-10 lg:justify-between lg:py-10"
	>
		<a href={resolve('/')} class="self-start"><Logo onRed /></a>
		<div class="flex items-center gap-5 lg:flex-col lg:items-start lg:gap-8">
			<div
				class="shrink-0 rounded-box bg-base-100 px-4 py-3 text-base-content lg:px-10 lg:py-8 lg:shadow-2xl"
			>
				<HanziWord
					hanzi="马上"
					pinyin="mǎ shàng"
					glosses={['horse', 'on']}
					size="clamp(2.5rem, 9vw, 8rem)"
				/>
			</div>
			<p class="max-w-sm lg:text-xl">
				<strong class="block text-xl lg:text-4xl">means right away</strong>
				What is already on horseback happens at once. Like signing in here.
			</p>
		</div>
		<a
			href={resolve('/')}
			class="hidden items-center gap-1.5 self-start underline-offset-4 hover:underline lg:inline-flex"
		>
			<ArrowLeft size={18} /> What is HSK Trainer?
		</a>
	</div>

	<div class="flex flex-1 flex-col bg-base-100 px-4 py-6 sm:px-10">
		<main class="m-auto w-full max-w-md py-10">
			{#if form?.sent}
				<h1 class="page-title">Check your inbox</h1>
				<p class="mt-3 mb-6">
					We sent an email to <strong class="break-words">{form.email}</strong>. Click the link in
					it, or type its PIN here.
				</p>

				{#if form.pinError}{@render problem(form.pinError)}{/if}

				<form method="POST" action="?/pin" use:enhance={track('pin')}>
					<input type="hidden" name="email" value={form.email} />
					<label for="pin" class="mb-1.5 block font-bold">6-digit PIN</label>
					<!-- svelte-ignore a11y_autofocus -->
					<input
						id="pin"
						type="text"
						name="pin"
						inputmode="numeric"
						maxlength="6"
						oninput={(e) => {
							e.currentTarget.value = e.currentTarget.value.replace(/\D/g, '');
						}}
						autocomplete="one-time-code"
						autofocus
						required
						class="input input-lg w-full text-center text-3xl font-bold tracking-[0.4em]"
					/>
					<button class="btn mt-4 w-full btn-primary btn-lg" disabled={pending !== null}>
						{pending === 'pin' ? 'Signing in...' : 'Sign in'}
					</button>
				</form>

				<div class="mt-6 flex flex-wrap justify-between gap-2">
					<form method="POST" action="?/send" use:enhance={track('resend')}>
						<input type="hidden" name="email" value={form.email} />
						<button class="btn px-0 btn-link" disabled={pending !== null}>
							{pending === 'resend' ? 'Sending...' : 'Send a new email'}
						</button>
					</form>
					<a href={resolve('/login')} class="btn px-0 btn-link">Use a different address</a>
				</div>
			{:else}
				<h1 class="page-title">Sign in with your email</h1>
				<p class="mt-3 mb-6">
					You get a link, you click it, you are in. If you are new here, it works the same way: no
					password, nothing to fill in, and it is free.
				</p>

				{#if form?.error}
					{@render problem(form.error)}
				{:else if data.linkInvalid && !form}
					{@render problem(
						'This sign-in link was already used or has expired. Enter your email to get a new one.'
					)}
				{:else if data.rizinosMessage && !form}
					{@render problem(data.rizinosMessage.text)}
				{/if}

				<form method="POST" action="?/send" use:enhance={track('send')}>
					<label for="email" class="mb-1.5 block font-bold">Email</label>
					<input
						id="email"
						type="email"
						name="email"
						value={form?.email ?? ''}
						placeholder="you@example.com"
						autocomplete="email"
						required
						class="input input-lg w-full"
					/>
					<button class="btn mt-4 w-full btn-primary btn-lg" disabled={pending !== null}>
						{pending === 'send' ? 'Sending...' : 'Send me a link'}
					</button>
				</form>

				{#if data.rizinos}
					<!-- Not a page of this app: the server answers with a redirect to RizinOS. -->
					<div class="divider my-5 text-sm text-base-content/75">or</div>
					<a href="/auth/rizinos" data-sveltekit-reload class="btn w-full btn-outline btn-lg">
						Login with RizinOS
					</a>
				{/if}
			{/if}
		</main>
	</div>
</div>
