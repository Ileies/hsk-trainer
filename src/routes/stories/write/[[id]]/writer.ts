/** What all parts of the story writer need to know about the story that is open. */
import { createContext } from 'svelte';
import type { IsKnown } from '#lib/stories/edit.js';
import type { Lexicon, LexiconEntry, VocabIndex } from '#lib/stories/markup.js';

export type WriterContext = {
	readonly vocab: VocabIndex;
	/** Words of the app and of this story */
	readonly lexicon: Lexicon;
	readonly isKnown: IsKnown;
	/** Words only this story has */
	isOwnWord: (word: string) => boolean;
	/** Adds or changes one in the whole story, null removes it */
	setOwnWord: (word: string, entry: LexiconEntry | null) => void;
};

export const [getWriter, setWriter] = createContext<WriterContext>();
