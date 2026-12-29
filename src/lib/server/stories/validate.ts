/** Rebuilds a story from what the browser sent, so that nothing unexpected gets into the database. */
import type { StoryChapter, StoryFile, StoryLine } from '#lib/stories/format.js';
import { splitWords, StoryMarkupError, type Lexicon } from '#lib/stories/markup.js';

/** Far above every real story. They keep one user from filling the disk or blocking the server. */
const MAX = {
	chapters: 30,
	paragraphs: 200,
	sentences: 200,
	line: 1000,
	title: 200,
	description: 500,
	words: 500,
	word: 60,
	questions: 20,
	options: 6,
	answer: 300
};

export class InvalidStory extends Error {}

function text(value: unknown, max: number, what: string): string {
	if (typeof value !== 'string') throw new InvalidStory(`${what} is not a text`);
	if (value.length > max) throw new InvalidStory(`${what} is longer than ${max} characters`);
	return value;
}

function list(value: unknown, max: number, what: string): unknown[] {
	if (!Array.isArray(value)) throw new InvalidStory(`${what} are not a list`);
	if (value.length > max) throw new InvalidStory(`More than ${max} ${what.toLowerCase()}`);
	return value;
}

function record(value: unknown, what: string): Record<string, unknown> {
	if (typeof value !== 'object' || value === null || Array.isArray(value)) {
		throw new InvalidStory(`${what} is not an object`);
	}
	return value as Record<string, unknown>;
}

function line(value: unknown, max: number, what: string): StoryLine {
	const { zh, en } = record(value, what);
	const result = { zh: text(zh, max, what), en: text(en, max, what) };
	try {
		// The writer can always open what was saved, even when words are still unknown
		splitWords(result.zh);
	} catch (err) {
		if (err instanceof StoryMarkupError) throw new InvalidStory(`${what}: ${err.message}`);
		throw err;
	}
	return result;
}

export function readWordList(value: unknown): Lexicon {
	const entries = Object.entries(record(value, 'The word list'));
	if (entries.length > MAX.words) throw new InvalidStory(`More than ${MAX.words} own words`);
	// Without `parts`: words that are made of each other would never end
	return Object.fromEntries(
		entries.map(([word, entry]) => {
			const { pinyin, en } = record(entry, 'A word');
			return [
				text(word, MAX.word, 'A word'),
				{ pinyin: text(pinyin, MAX.word, 'A pinyin'), en: text(en ?? '', MAX.word, 'A meaning') }
			];
		})
	);
}

function chapter(value: unknown): StoryChapter {
	const { title, paragraphs, questions } = record(value, 'A chapter');
	const result: StoryChapter = {
		...(title ? { title: line(title, MAX.title, 'A chapter title') } : {}),
		paragraphs: list(paragraphs, MAX.paragraphs, 'Paragraphs').map((paragraph) =>
			list(paragraph, MAX.sentences, 'Sentences').map((entry) =>
				line(entry, MAX.line, 'A sentence')
			)
		),
		questions: list(questions, MAX.questions, 'Questions').map((entry) => {
			const { question, options, answer } = record(entry, 'A question');
			return {
				question: text(question, MAX.answer, 'A question'),
				options: list(options, MAX.options, 'Answers').map((o) => text(o, MAX.answer, 'An answer')),
				answer: Number.isInteger(answer) ? (answer as number) : -1
			};
		})
	};
	if (result.paragraphs.flat().length > MAX.sentences) {
		throw new InvalidStory(`More than ${MAX.sentences} sentences in a chapter`);
	}
	return result;
}

/** Throws `InvalidStory`. The result can still have the problems of `checkStory`, like any draft. */
export function readStory(value: unknown): StoryFile {
	const story = record(value, 'The story');
	const hskLevel = story.hskLevel;
	if (!Number.isInteger(hskLevel) || (hskLevel as number) < 1 || (hskLevel as number) > 6) {
		throw new InvalidStory('The HSK level is not between 1 and 6');
	}
	const own = readWordList(story.words ?? {});
	return {
		title: line(story.title, MAX.title, 'The title'),
		hskLevel: hskLevel as number,
		description: text(story.description, MAX.description, 'The description').trim(),
		...(Object.keys(own).length > 0 ? { words: own } : {}),
		chapters: list(story.chapters, MAX.chapters, 'Chapters').map(chapter)
	};
}
