/**
 * Mandarin speech through the browser's own voices. `speech.available` stays false when the
 * device has none, so the UI can hide its buttons instead of reading Chinese in an English voice.
 */
class Speech {
	#voice = $state<SpeechSynthesisVoice | null>(null);
	#run = 0;
	#started = false;

	/** Load the voices. Browsers deliver them late, so call this once from the client. */
	init() {
		if (this.#started || !('speechSynthesis' in window)) return;
		this.#started = true;
		const pickVoice = () => {
			const mandarin = speechSynthesis
				.getVoices()
				.filter((v) => /^(zh[-_]CN|cmn)/i.test(v.lang) || v.lang === 'zh');
			this.#voice = mandarin.find((v) => v.localService) ?? mandarin[0] ?? null;
		};
		pickVoice();
		speechSynthesis.addEventListener('voiceschanged', pickVoice);
	}

	get available() {
		return this.#voice !== null;
	}

	/** Speak and resolve to true when finished, or to false when interrupted. */
	speak(text: string, rate: number): Promise<boolean> {
		this.stop();
		if (!this.#voice) return Promise.resolve(false);
		const run = this.#run;
		const utterance = new SpeechSynthesisUtterance(text);
		utterance.voice = this.#voice;
		utterance.lang = this.#voice.lang;
		utterance.rate = rate;
		return new Promise((resolve) => {
			utterance.onend = () => resolve(run === this.#run);
			utterance.onerror = () => resolve(false);
			speechSynthesis.speak(utterance);
		});
	}

	stop() {
		this.#run++;
		if ('speechSynthesis' in globalThis) speechSynthesis.cancel();
	}
}

export const speech = new Speech();
