<script lang="ts">
	import { BookOpen } from '@lucide/svelte';
	import type { ActionData, PageData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();
</script>

<svelte:head>
	<title>Sign in - HSK Trainer</title>
	<meta
		name="description"
		content="Learn Chinese vocabulary from the official HSK word lists, levels 1 to 6: flashcards with typed pinyin, graded stories, a word map and AI explanations."
	/>
</svelte:head>

<div class="min-h-dvh flex items-center justify-center bg-base-200 px-4">
	<div class="card bg-base-100 shadow-xl w-full max-w-sm">
		<div class="card-body gap-6">
			<div class="flex flex-col items-center gap-2 text-center">
				<div class="text-primary">
					<BookOpen size={40} />
				</div>
				<h1 class="text-2xl font-bold">HSK Trainer</h1>
				{#if form?.sent}
					<p class="text-base-content/70 text-sm">
						Check your inbox at <strong>{form.email}</strong> and enter the PIN below, or click the link
						in the email.
					</p>
				{:else}
					<p class="text-base-content/70 text-sm">Enter your email to receive a sign-in link.</p>
				{/if}
			</div>

			{#if form?.sent}
				<form method="POST" action="?/pin" class="flex flex-col gap-4">
					<input type="hidden" name="email" value={form.email} />

					{#if form?.pinError}
						<div class="alert alert-error text-sm">
							<span>{form.pinError}</span>
						</div>
					{/if}

					<fieldset class="fieldset">
						<legend class="fieldset-legend">6-digit PIN</legend>
						<!-- svelte-ignore a11y_autofocus -->
						<input
							type="text"
							name="pin"
							inputmode="numeric"
							maxlength="6"
							oninput={(e) => {
								const el = e.currentTarget as HTMLInputElement;
								el.value = el.value.replace(/\D/g, '');
							}}
							placeholder="123456"
							autocomplete="one-time-code"
							autofocus
							required
							class="input input-bordered w-full text-center text-2xl tracking-widest font-mono"
						/>
					</fieldset>

					<button type="submit" class="btn btn-primary w-full">Sign in</button>
				</form>

				<div class="divider text-xs text-base-content/70">or</div>

				<form method="POST" action="?/send">
					<input type="hidden" name="email" value={form?.email} />
					<button type="submit" class="btn btn-ghost btn-sm w-full text-base-content/70">
						Send a new link
					</button>
				</form>
			{:else}
				<form method="POST" action="?/send" class="flex flex-col gap-4">
					{#if data.rizinosMessage && !form}
						<div class="alert alert-warning text-sm" role="alert">
							<span>{data.rizinosMessage.text}</span>
						</div>
					{/if}
					{#if form?.error}
						<div class="alert alert-error text-sm">
							<span>{form.error}</span>
						</div>
					{/if}

					<fieldset class="fieldset">
						<legend class="fieldset-legend">Email</legend>
						<input
							type="email"
							name="email"
							value={form?.email ?? ''}
							placeholder="you@example.com"
							autocomplete="email"
							required
							class="input input-bordered w-full"
						/>
					</fieldset>

					<button type="submit" class="btn btn-primary w-full">Send sign-in link</button>
				</form>

				{#if data.rizinos}
					<div class="divider my-0 text-xs text-base-content/70">or</div>

					<!-- Not a page of this app: the server answers with a redirect to RizinOS. -->
					<a href="/auth/rizinos" data-sveltekit-reload class="btn btn-outline w-full">
						Login with RizinOS
					</a>
				{/if}
			{/if}
		</div>
	</div>
</div>
