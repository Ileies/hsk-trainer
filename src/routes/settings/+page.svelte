<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	const CONFIRM_WORD = 'RESET';
	let confirmText = $state('');
	let confirmed = $derived(confirmText === CONFIRM_WORD);
</script>

<svelte:head>
	<title>Account - HSK Trainer</title>
</svelte:head>

<div class="mx-auto max-w-2xl">
	<h1 class="page-title mb-6">Account</h1>

	{#if data.rizinosMessage}
		<p
			class={[
				'mb-6 border-l-4 px-4 py-3',
				data.rizinosMessage.ok ? 'border-hanzi bg-hanzi/5' : 'border-warning bg-warning/10'
			]}
			role="alert"
		>
			{data.rizinosMessage.text}
		</p>
	{/if}

	<div class="sheet divide-y divide-base-300">
		<section class="flex flex-wrap items-center justify-between gap-4 p-6">
			<div class="min-w-0">
				<h2 class="text-xl font-bold">Signed in</h2>
				<p class="break-words text-base-content/80">{data.user?.email}</p>
			</div>
			<form method="POST" action="/auth/logout">
				<button class="btn">Sign out</button>
			</form>
		</section>

		{#if data.rizinos}
			<section class="flex flex-wrap items-center justify-between gap-4 p-6">
				<div class="min-w-0 flex-1 basis-64">
					<h2 class="text-xl font-bold">RizinOS account</h2>
					<p class="text-base-content/80">
						{data.rizinos.connected
							? 'Connected. You can sign in with RizinOS or with your email.'
							: 'Connect it to sign in without an email. Your progress stays as it is.'}
					</p>
				</div>
				{#if data.rizinos.connected}
					<form method="POST" action="?/disconnectRizinos" use:enhance>
						<button class="btn">Disconnect</button>
					</form>
				{:else}
					<!-- Not a page of this app: the server answers with a redirect to RizinOS. -->
					<a href="/auth/rizinos" data-sveltekit-reload class="btn">Connect</a>
				{/if}
			</section>
		{/if}

		<section class="flex flex-wrap items-center justify-between gap-4 p-6">
			<div class="min-w-0 flex-1 basis-64">
				<h2 class="text-xl font-bold">About the app</h2>
				<p class="text-base-content/80">HSK Trainer is a private project. The source is public.</p>
			</div>
			<div class="flex gap-2">
				<a href={resolve('/privacy')} class="btn">Privacy</a>
				<a
					href="https://github.com/Ileies/hsk-trainer"
					target="_blank"
					rel="noopener noreferrer"
					class="btn">GitHub</a
				>
			</div>
		</section>
	</div>

	<section class="sheet mt-8 border-brand/50 p-6">
		<h2 class="text-xl font-bold text-brand">Start over</h2>
		<p class="mt-1 text-base-content/80">
			Marks all words as unlearned and all stories as unread, and removes your stars. This cannot be
			undone.
		</p>
		<form
			method="POST"
			action="?/reset"
			class="mt-4 flex flex-wrap items-end gap-2"
			use:enhance={() => {
				confirmText = '';
				return async ({ update }) => update({ reset: true });
			}}
		>
			<div>
				<label for="reset-confirm" class="mb-1 block text-sm">
					Type <strong>{CONFIRM_WORD}</strong> to confirm
				</label>
				<input
					id="reset-confirm"
					type="text"
					class="input w-44"
					bind:value={confirmText}
					autocomplete="off"
				/>
			</div>
			<button class="btn btn-error" disabled={!confirmed}>Reset all progress</button>
		</form>
	</section>
</div>
