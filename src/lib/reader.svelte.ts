/** Reading preferences, kept in localStorage. */

export const SCRIPTS = [
	{
		id: 'mixed',
		label: 'Mixed',
		hint: 'English that turns into Chinese with every word you learn'
	},
	{ id: 'pinyin', label: 'Pinyin', hint: 'Pinyin, and characters you know' },
	{ id: 'both', label: 'Both', hint: 'Characters with pinyin above' },
	{ id: 'hanzi', label: '汉字', hint: 'Characters only' }
] as const;
export type Script = (typeof SCRIPTS)[number]['id'];

export const HELPS = [
	{ id: 'fade', label: 'Fading', hint: 'Meaning the first times a new word appears' },
	{ id: 'always', label: 'Always', hint: 'Meaning under every new word' },
	{ id: 'off', label: 'Off', hint: 'No meanings, tap a word to look it up' }
] as const;
export type Help = (typeof HELPS)[number]['id'];

export const RATES = [0.6, 0.8, 1] as const;

const STORAGE_KEY = 'story-display';

class ReaderSettings {
	script = $state<Script>('mixed');
	help = $state<Help>('fade');
	rate = $state<number>(0.8);

	load() {
		try {
			const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
			if (SCRIPTS.some((s) => s.id === saved.script)) this.script = saved.script;
			if (HELPS.some((h) => h.id === saved.help)) this.help = saved.help;
			if (RATES.includes(saved.rate)) this.rate = saved.rate;
		} catch {
			// unreadable settings: keep the defaults
		}
	}

	set(change: Partial<{ script: Script; help: Help; rate: number }>) {
		Object.assign(this, change);
		const { script, help, rate } = this;
		localStorage.setItem(STORAGE_KEY, JSON.stringify({ script, help, rate }));
	}
}

export const reader = new ReaderSettings();
