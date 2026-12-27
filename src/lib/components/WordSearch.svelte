<script lang="ts" module>
	export type FoundWord = {
		id: number;
		hanzi: string;
		pinyin: string;
		english: string;
		hskLevel: number;
	};
</script>

<script lang="ts">
	import { Search } from '@lucide/svelte';
	import { reportClientError } from '#lib/api.js';

	interface Props {
		placeholder: string;
		onselect: (word: FoundWord, query: string) => void;
		/** Shows all results. Without it, Enter takes the first word. */
		onsubmit?: (query: string) => void;
		class?: string;
	}

	let { placeholder, onselect, onsubmit, class: className = '' }: Props = $props();

	const LIMIT = 6;
	const id = $props.id();

	let query = $state('');
	let words = $state.raw<FoundWord[]>([]);
	let open = $state(false);
	/** Position in the list, one after the last word is "All results", -1 is the input itself */
	let active = $state(-1);
	let input: HTMLInputElement | undefined = $state();
	let timer: ReturnType<typeof setTimeout> | undefined;
	let run = 0;

	let optionCount = $derived(words.length + (onsubmit ? 1 : 0));

	export function focus() {
		input?.focus();
		input?.select();
	}

	function close() {
		open = false;
		active = -1;
	}

	function reset() {
		clearTimeout(timer);
		run++;
		query = '';
		words = [];
		close();
	}

	function oninput() {
		clearTimeout(timer);
		const current = ++run;
		const q = query.trim();
		if (!q) {
			words = [];
			close();
			return;
		}
		timer = setTimeout(async () => {
			try {
				const res = await fetch(`/api/search?q=${encodeURIComponent(q)}&limit=${LIMIT}`);
				const found: FoundWord[] = res.ok ? await res.json() : [];
				// A slow answer must not replace the one for a newer query
				if (current !== run) return;
				words = found;
				open = found.length > 0;
				active = -1;
			} catch (err) {
				reportClientError('search', err);
			}
		}, 200);
	}

	function choose(index: number) {
		const q = query.trim();
		const word = words[index];
		if (word) onselect(word, q);
		else if (q && onsubmit) onsubmit(q);
		else return;
		reset();
		input?.blur();
	}

	function onkeydown(e: KeyboardEvent) {
		if (e.key === 'Escape') {
			if (open) close();
			else input?.blur();
		} else if (e.key === 'Enter') {
			e.preventDefault();
			choose(active >= 0 ? active : onsubmit ? words.length : 0);
		} else if (open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
			e.preventDefault();
			const step = e.key === 'ArrowDown' ? 1 : -1;
			// One more place than options: the input
			const places = optionCount + 1;
			active = ((active + 1 + step + places) % places) - 1;
		}
	}
</script>

<div
	class="relative {className}"
	onfocusout={(e) => {
		if (!e.currentTarget.contains(e.relatedTarget as Node | null)) close();
	}}
>
	<label class="input input-sm flex w-full items-center gap-2">
		<Search size={16} class="shrink-0 text-base-content/60" />
		<input
			bind:this={input}
			bind:value={query}
			{oninput}
			{onkeydown}
			onfocus={() => (open = words.length > 0)}
			type="text"
			role="combobox"
			aria-expanded={open}
			aria-controls="{id}-list"
			aria-autocomplete="list"
			aria-activedescendant={active >= 0 ? `${id}-${active}` : undefined}
			aria-label={placeholder}
			{placeholder}
			class="min-w-0 grow"
			autocomplete="off"
			autocorrect="off"
			autocapitalize="off"
			spellcheck="false"
		/>
	</label>

	{#if open}
		<div
			id="{id}-list"
			role="listbox"
			aria-label="Words"
			class="sheet absolute top-full right-0 z-50 mt-1.5 w-full min-w-72 overflow-hidden shadow-xl"
		>
			{#each words as word, i (word.id)}
				<button
					type="button"
					id="{id}-{i}"
					role="option"
					aria-selected={active === i}
					tabindex="-1"
					class={[
						'flex w-full items-baseline gap-3 px-4 py-2 text-left',
						active === i ? 'bg-base-200' : 'hover:bg-base-200'
					]}
					onpointerdown={(e) => {
						e.preventDefault();
						choose(i);
					}}
				>
					<span lang="zh-CN" class="hanzi shrink-0 text-2xl leading-tight">{word.hanzi}</span>
					<span class="min-w-0 flex-1 truncate text-sm">
						<span class="font-medium text-pinyin">{word.pinyin}</span>
						<span class="text-base-content/80">{word.english}</span>
					</span>
					<span class="shrink-0 text-xs text-base-content/70">HSK {word.hskLevel}</span>
				</button>
			{/each}
			{#if onsubmit}
				<button
					type="button"
					id="{id}-{words.length}"
					role="option"
					aria-selected={active === words.length}
					tabindex="-1"
					class={[
						'w-full border-t border-base-300 px-4 py-2.5 text-left text-sm font-bold',
						active === words.length ? 'bg-base-200' : 'hover:bg-base-200'
					]}
					onpointerdown={(e) => {
						e.preventDefault();
						choose(words.length);
					}}
				>
					All results for "{query.trim()}"
				</button>
			{/if}
		</div>
	{/if}
</div>
