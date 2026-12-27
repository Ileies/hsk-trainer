import type { Mastery } from '#lib/stories.js';

/** One color per step, everywhere in the app: grey, then blue, then green. */
export const MASTERY_STYLE: Record<Mastery, { label: string; text: string; fill: string }> = {
	new: {
		label: 'English',
		text: 'text-base-content/80',
		fill: 'bg-new'
	},
	pinyin: {
		label: 'Pinyin',
		text: 'text-pinyin',
		fill: 'bg-pinyin'
	},
	hanzi: {
		label: 'Characters',
		text: 'text-hanzi',
		fill: 'bg-hanzi'
	}
};
