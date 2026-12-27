<script lang="ts">
	import { resolve } from '$app/paths';

	let { rizinos }: { rizinos: boolean } = $props();

	const id = $props.id();
	let sending = $state(false);
</script>

<!-- After a "back" the page can come out of the cache with the button still disabled -->
<svelte:window onpageshow={() => (sending = false)} />

<!-- For the red cover. The login page answers: "Check your inbox". -->
<form
	method="POST"
	action="{resolve('/login')}?/send"
	class="max-w-xl"
	onsubmit={() => (sending = true)}
>
	<label for={id} class="mb-2 block text-lg font-bold">Your email is all it takes</label>
	<div class="flex flex-wrap gap-2">
		<input
			{id}
			type="email"
			name="email"
			required
			autocomplete="email"
			placeholder="you@example.com"
			class="input input-lg w-full border-white sm:w-auto sm:min-w-56 sm:flex-1 text-base-content"
		/>
		<button class="btn w-full btn-primary btn-lg sm:w-auto" disabled={sending}>
			{sending ? 'Sending...' : 'Start for free'}
		</button>
	</div>
	<p class="mt-3">You get a link, you click it, you are in. No password, nothing to fill in.</p>
</form>
{#if rizinos}
	<p class="mt-5 flex flex-wrap items-center gap-3">
		or
		<!-- Not a page of this app: the server answers with a redirect to RizinOS. -->
		<a
			href="/auth/rizinos"
			data-sveltekit-reload
			class="btn border-white/70 text-white btn-ghost hover:bg-white/15">Login with RizinOS</a
		>
	</p>
{/if}
