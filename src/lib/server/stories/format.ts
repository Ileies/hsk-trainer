/** The format of the files in ./content. See README.md in this directory for authoring rules. */
import type { StoryQuestion } from '#lib/stories.js';
import type { Lexicon } from './markup.js';

/** Both use the markup described in markup.ts. `en` is a natural translation, linked to `zh`. */
export type StoryLine = { zh: string; en: string };

export type StoryChapter = {
	/** Only stories with several chapters name them */
	title?: StoryLine;
	paragraphs: StoryLine[][];
	questions: StoryQuestion[];
};

export type StoryFile = {
	title: StoryLine;
	hskLevel: number;
	description: string;
	/** Names and words that only this story needs */
	words?: Lexicon;
	chapters: StoryChapter[];
};
