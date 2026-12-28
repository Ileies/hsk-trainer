<script lang="ts">
	import LevelPicker from '../LevelPicker.svelte';

	interface Props {
		level: number | null;
		/** Without it the level is fixed and only shown */
		onlevel?: (level: number | null) => void;
		forgiveTypos: boolean;
		onforgive: () => void;
		/** Words of this session, 0 hides the progress */
		total: number;
		done: number;
	}

	let { level, onlevel, forgiveTypos, onforgive, total, done }: Props = $props();
</script>

<div class="mb-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
	{#if onlevel}
		<LevelPicker value={level} onselect={onlevel} />
	{:else}
		<!-- As high as the picker, so the card below stays where it is -->
		<p class="flex min-h-10.5 items-center font-bold">
			{level === null ? 'All levels mixed' : `HSK ${level}`}
		</p>
	{/if}
	<label
		class="flex cursor-pointer items-center gap-2 text-sm"
		title="AI decides whether a wrong answer is only a typo"
	>
		<input
			type="checkbox"
			class="toggle toggle-sm toggle-primary"
			checked={forgiveTypos}
			onchange={onforgive}
		/>
		Forgive typos
	</label>
</div>

{#if total > 0}
	<div class="mb-5">
		<progress
			class="progress h-1.5 w-full bg-base-300 progress-primary"
			value={done}
			max={total}
			aria-label="Words done in this session"
		></progress>
		<p class="text-sm text-base-content/75">
			{done.toLocaleString('en')} of {total.toLocaleString('en')} words in this session
		</p>
	</div>
{/if}
