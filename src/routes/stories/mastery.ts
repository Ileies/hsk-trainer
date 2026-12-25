import type { Mastery } from '#lib/stories.js';

/** One color per step, everywhere in the stories: grey, then blue, then green. */
export const MASTERY_STYLE: Record<Mastery, { label: string; text: string; fill: string }> = {
	new: {
		label: 'English',
		text: 'text-base-content/80',
		fill: 'bg-slate-400'
	},
	pinyin: {
		label: 'Pinyin',
		text: 'text-blue-600',
		fill: 'bg-blue-400'
	},
	hanzi: {
		label: 'Characters',
		text: 'text-green-700',
		fill: 'bg-green-500'
	}
};
