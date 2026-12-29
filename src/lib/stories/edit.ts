/**
 * Editing a sentence without seeing its markup: the author types plain Chinese and English, the
 * words and links follow. Pure module, used by the story writer and by the AI that helps there.
 */
import type { MixPart } from '#lib/stories.js';
import type { StoryFile, StoryLine } from './format.js';
import {
	joinTranslation,
	joinWords,
	parseTranslation,
	PUNCTUATION,
	splitWords,
	wordText,
	type Lexicon,
	type VocabIndex,
	type WordMarkup
} from './markup.js';

export type IsKnown = (word: string) => boolean;

export function knownWords(vocab: VocabIndex, lexicon: Lexicon): IsKnown {
	return (word) => vocab.has(word) || Object.hasOwn(lexicon, word);
}

export const emptyLine = (): StoryLine => ({ zh: '', en: '' });

export const emptyStory = (): StoryFile => ({
	title: emptyLine(),
	hskLevel: 1,
	description: '',
	chapters: [{ paragraphs: [[emptyLine()]], questions: [] }]
});

// --- Splitting Chinese into words ---

const FULL_WIDTH: Record<string, string> = {
	',': '，',
	'.': '。',
	'!': '！',
	'?': '？',
	':': '：',
	';': '；',
	'(': '（',
	')': '）',
	'「': '“',
	'」': '”',
	'『': '‘',
	'』': '’'
};

/** Straight quotes do not say whether they open or close, so every second one closes. */
function alternate(straight: string, open: string, close: string): (mark: string) => string {
	let isOpen = false;
	return (mark) => {
		isOpen = mark === straight ? !isOpen : mark === open;
		return isOpen ? open : close;
	};
}

/** Chinese punctuation, no spaces, and none of the characters the markup needs. */
export function cleanChinese(text: string): string {
	return text
		.replace(/\.{3,}|。{3,}/g, '……')
		.replace(/(?<!\d)[.,]|[.,](?!\d)|[!?:;()「」『』]/g, (mark) => FULL_WIDTH[mark])
		.replace(/["“”]/g, alternate('"', '“', '”'))
		.replace(/(?<![a-z])['‘’]|['‘’](?![a-z])/gi, alternate("'", '‘', '’'))
		.replace(/[\s{}[\]+|]/g, '');
}

/** An unknown character costs more than any way around it */
const UNKNOWN_COST = 20;
const MAX_WORD_LENGTH = 8;

/**
 * Splits text without punctuation into as few known words as possible. Of two ways with the same
 * number, the one with the shorter word first is right more often: 不 知道, not 不知 道.
 */
export function segment(text: string, isKnown: IsKnown): string[] {
	const best = Array<number>(text.length + 1).fill(Infinity);
	const length = Array<number>(text.length).fill(1);
	best[text.length] = 0;
	for (let i = text.length - 1; i >= 0; i--) {
		// Latin letters and digits stay together
		const other = text.slice(i).match(/^\P{Script=Han}+/u)?.[0].length ?? 1;
		best[i] = UNKNOWN_COST + best[i + other];
		length[i] = other;
		for (let n = 1; n <= Math.min(MAX_WORD_LENGTH, text.length - i); n++) {
			if (!isKnown(text.slice(i, i + n))) continue;
			const cost = 1 + best[i + n];
			if (cost < best[i]) {
				best[i] = cost;
				length[i] = n;
			}
		}
	}

	const words: string[] = [];
	let isUnknown = false;
	for (let i = 0; i < text.length; i += length[i]) {
		const word = text.slice(i, i + length[i]);
		const wasUnknown = isUnknown;
		isUnknown = /\p{Script=Han}/u.test(word) && !isKnown(word);
		// Unknown characters next to each other are probably one word
		if (isUnknown && wasUnknown) words[words.length - 1] += word;
		else words.push(word);
	}
	return words;
}

const TEXT_OR_MARKS = new RegExp(`[${PUNCTUATION}]+|[^${PUNCTUATION}]+`, 'g');

/** Plain text as markup */
export function markWords(text: string, isKnown: IsKnown): string {
	return (text.match(TEXT_OR_MARKS) ?? [])
		.map((part) => (PUNCTUATION.includes(part[0]) ? part : segment(part, isKnown).join(' ')))
		.join('');
}

/** Like `splitWords`, but a quote that is still open at the end does not get lost. */
export function readWords(zh: string): WordMarkup[] {
	const { words, rest } = splitWords(zh);
	const last = words.at(-1);
	if (last) last.after += rest;
	return words;
}

export function plainChinese(zh: string): string {
	return readWords(zh)
		.map(({ raw, before, after }) => before + wordText(raw) + after)
		.join('');
}

// --- Following changes ---

/** What two texts have in common at the start and at the end */
function commonEnds(before: string, after: string): { start: number; end: number } {
	const max = Math.min(before.length, after.length);
	let start = 0;
	while (start < max && before[start] === after[start]) start++;
	let end = 0;
	while (end < max - start && before.at(-1 - end) === after.at(-1 - end)) end++;
	return { start, end };
}

/** Where the words stand in the plain text, with and without their punctuation */
function positions(words: WordMarkup[]) {
	let end = 0;
	return words.map(({ raw, before, after }) => {
		const start = end;
		const from = start + before.length;
		const to = from + wordText(raw).length;
		end = to + after.length;
		return { start, from, to, end };
	});
}

const isCustom = ({ raw, gloss }: WordMarkup) => gloss !== undefined || /[[+]/.test(raw);

/**
 * The words of the changed text. Only the part between two punctuation marks that was changed is
 * split again, and in it the words that got a meaning or a reading stay. `moved` has the new
 * positions of every old word.
 */
function retext(old: WordMarkup[], text: string, isKnown: IsKnown) {
	const before = old.map((w) => w.before + wordText(w.raw) + w.after).join('');
	const common = commonEnds(before, text);
	const changeEnd = before.length - common.end;
	const shift = text.length - before.length;
	const at = positions(old);

	const hasMark = (i: number) => Boolean(old[i - 1]?.after || old[i]?.before);
	let head = 0;
	for (let i = 1; i <= old.length && at[i - 1].end <= common.start; i++) if (hasMark(i)) head = i;
	let tail = old.length;
	for (let i = old.length - 1; i >= head && at[i].start >= changeEnd; i--) if (hasMark(i)) tail = i;

	const parts = [joinWords(old.slice(0, head))];
	let cursor = head > 0 ? at[head - 1].end : 0;
	for (let i = head; i < tail; i++) {
		if (!isCustom(old[i])) continue;
		const { from, to } = at[i];
		const moved = to <= common.start ? 0 : from >= changeEnd ? shift : null;
		if (moved === null) continue;
		parts.push(markWords(text.slice(cursor, from + moved), isKnown));
		parts.push(joinWords([{ ...old[i], before: '', after: '' }]));
		cursor = to + moved;
	}
	const tailStart = tail < old.length ? at[tail].start + shift : text.length;
	parts.push(markWords(text.slice(cursor, tailStart), isKnown));
	parts.push(joinWords(old.slice(tail)));

	const words = readWords(parts.filter(Boolean).join(' '));
	const now = positions(words);
	const moved = at.map(({ from, to }) => {
		const found = new Set<number>();
		for (let i = from; i < to; i++) {
			if (i >= common.start && i < changeEnd) continue;
			const position = i < common.start ? i : i + shift;
			found.add(now.findIndex((word) => position >= word.from && position < word.to));
		}
		return [...found].filter((i) => i >= 0);
	});
	return { words, moved };
}

const readLinks = (en: string, words: WordMarkup[]) =>
	parseTranslation(
		en,
		words.map(({ raw }) => ({ text: wordText(raw) })),
		true
	).mix;

const writeLine = (words: WordMarkup[], mix: MixPart[]): StoryLine => ({
	zh: joinWords(words),
	en: joinTranslation(
		mix,
		words.map(({ raw }) => ({ text: wordText(raw) }))
	)
});

/** Lets the links follow words that have moved. A word can only have one link. */
function moveLinks(mix: MixPart[], moved: number[][]): MixPart[] {
	const used = new Set<number>();
	return mix.map(({ text, tokens }) => ({
		text,
		tokens: tokens
			.flatMap((i) => moved[i])
			.filter((i) => !used.has(i) && used.add(i))
			.sort((a, b) => a - b)
	}));
}

/** The line with this plain Chinese text */
export function setChinese(line: StoryLine, text: string, isKnown: IsKnown): StoryLine {
	const old = readWords(line.zh);
	const { words, moved } = retext(old, cleanChinese(text), isKnown);
	return writeLine(words, moveLinks(readLinks(line.en, old), moved));
}

// --- Words ---

/** Changes how one word is written: its reading or its meaning in this sentence */
export function setWord(
	line: StoryLine,
	index: number,
	change: Partial<Pick<WordMarkup, 'raw' | 'gloss'>>
): StoryLine {
	const words = readWords(line.zh);
	words[index] = { ...words[index], ...change };
	return { ...line, zh: joinWords(words) };
}

/** Replaces some words by others with the same characters */
function regroup(line: StoryLine, start: number, count: number, raws: string[]): StoryLine {
	const old = readWords(line.zh);
	const words: WordMarkup[] = raws.map((raw) => ({ raw, before: '', after: '' }));
	words[0].before = old[start].before;
	words[words.length - 1].after = old[start + count - 1].after;
	const shift = raws.length - count;
	const moved = old.map((_, i) => {
		if (i < start) return [i];
		return i < start + count ? raws.map((_, n) => start + n) : [i + shift];
	});
	const mix = moveLinks(readLinks(line.en, old), moved);
	return writeLine(old.toSpliced(start, count, ...words), mix);
}

export function canJoin(words: WordMarkup[], index: number): boolean {
	return index + 1 < words.length && !words[index].after && !words[index + 1].before;
}

/** Makes one word of this one and the next: a known one if there is one, else a compound */
export function joinWithNext(line: StoryLine, index: number, isKnown: IsKnown): StoryLine {
	const words = readWords(line.zh);
	if (!canJoin(words, index)) return line;
	const raws = [words[index].raw, words[index + 1].raw];
	const text = raws.map(wordText).join('');
	return regroup(line, index, 2, [isKnown(text) ? text : raws.join('+')]);
}

/** Splits a compound into its parts, any other word into the shorter words in it */
export function splitWord(line: StoryLine, index: number, isKnown: IsKnown): StoryLine {
	const { raw } = readWords(line.zh)[index];
	const text = wordText(raw);
	let raws = raw.split('+');
	if (raws.length === 1) raws = segment(text, (word) => word !== text && isKnown(word));
	if (raws.length === 1) raws = [...text];
	return regroup(line, index, 1, raws);
}

/** Makes one word of every place where these characters stand, after the story got it as a word */
export function useOwnWord(line: StoryLine, text: string): StoryLine {
	let result = line;
	for (let start = 0; start < readWords(result.zh).length; start++) {
		const words = readWords(result.zh);
		let found = '';
		let count = 0;
		while (found.length < text.length && start + count < words.length) {
			if (count > 0 && !canJoin(words, start + count - 1)) break;
			found += wordText(words[start + count++].raw);
		}
		if (found === text) result = regroup(result, start, count, [text]);
	}
	return result;
}

// --- Translation ---

/** The translation as text, with the number of the link that every character belongs to (or -1) */
type Linked = { text: string; owner: number[]; links: number[][] };

function toLinked(mix: MixPart[]): Linked {
	const links = mix.map(({ tokens }) => tokens);
	const owner = mix.flatMap(({ text, tokens }, i) =>
		Array<number>(text.length).fill(tokens.length > 0 ? i : -1)
	);
	return { text: mix.map(({ text }) => text).join(''), owner, links };
}

function toMix({ text, owner, links }: Linked): MixPart[] {
	const mix: MixPart[] = [];
	const add = (part: string, tokens: number[]) => {
		const last = mix.at(-1);
		if (!part) return;
		if (last && last.tokens.length === 0 && tokens.length === 0) last.text += part;
		else mix.push({ text: part, tokens });
	};
	for (let start = 0; start < text.length; ) {
		let end = start + 1;
		while (end < text.length && owner[end] === owner[start]) end++;
		const part = text.slice(start, end);
		const tokens = links[owner[start]] ?? [];
		const inner = part.trim();
		if (tokens.length === 0 || !inner) add(part, []);
		else {
			// A link never starts or ends with a space
			const lead = part.length - part.trimStart().length;
			add(part.slice(0, lead), []);
			add(inner, tokens);
			add(part.slice(lead + inner.length), []);
		}
		start = end;
	}
	return mix;
}

export function plainEnglish(en: string): string {
	return parseTranslation(en, [], true).english;
}

const isLetter = (char: string | undefined) => /[\p{L}\p{N}'’-]/u.test(char ?? '');

/** The line with this plain translation. Links stay at their words, also while those are typed. */
export function setEnglish(line: StoryLine, text: string): StoryLine {
	const words = readWords(line.zh);
	const old = toLinked(readLinks(line.en, words));
	const clean = text.replace(/[[\]|]/g, '');
	const { start, end } = commonEnds(old.text, clean);

	const left = old.owner[start - 1] ?? -1;
	const right = old.owner[old.text.length - end] ?? -1;
	const middle = Array<number>(clean.length - start - end).fill(-1);
	if (left >= 0 && left === right) middle.fill(left);
	else {
		for (let i = 0; left >= 0 && i < middle.length && isLetter(clean[start + i]); i++) {
			if (i > 0 || isLetter(clean[start - 1])) middle[i] = left;
			else break;
		}
		for (let i = middle.length - 1; right >= 0 && i >= 0; i--) {
			if (middle[i] >= 0 || !isLetter(clean[start + i]) || !isLetter(clean[start + i + 1])) break;
			middle[i] = right;
		}
	}
	const owner = [
		...old.owner.slice(0, start),
		...middle,
		...old.owner.slice(old.text.length - end)
	];
	return writeLine(words, toMix({ text: clean, owner, links: old.links }));
}

export type EnglishPart = {
	text: string;
	/** Marks and spaces between the words cannot be linked */
	isWord: boolean;
	start: number;
	/** The Chinese words it is linked to, by position */
	tokens: number[];
};

const ENGLISH_WORD = /[\p{L}\p{N}]+(?:(?:['’-]|(?<=\p{N})[.,](?=\p{N}))[\p{L}\p{N}]+)*/gu;

/** The translation in words, to click on */
export function englishParts(line: StoryLine): EnglishPart[] {
	const { text, owner, links } = toLinked(readLinks(line.en, readWords(line.zh)));
	const parts: EnglishPart[] = [];
	const add = (start: number, end: number, isWord: boolean) => {
		if (start === end) return;
		parts.push({ text: text.slice(start, end), isWord, start, tokens: links[owner[start]] ?? [] });
	};
	let end = 0;
	for (const match of text.matchAll(ENGLISH_WORD)) {
		add(end, match.index, false);
		end = match.index + match[0].length;
		add(match.index, end, true);
	}
	add(end, text.length, false);
	return parts;
}

/**
 * Links an English word (its position in `englishParts`) to a Chinese one, or takes the link away.
 * Words next to each other become one link: "came home" for 回家, "my" for 我 and 的.
 */
export function toggleLink(line: StoryLine, part: number, token: number): StoryLine {
	const words = readWords(line.zh);
	const linked = toLinked(readLinks(line.en, words));
	const { text, owner, links } = linked;
	const parts = englishParts(line);
	const { start } = parts[part];
	const end = start + parts[part].text.length;
	const fill = (from: number, to: number, link: number) => owner.fill(link, from, to);

	const own = links.findIndex((tokens, i) => tokens.includes(token) && owner.includes(i));
	const current = owner[start];
	const removeFromOwn = () => {
		if (own < 0) return;
		links[own] = links[own].filter((i) => i !== token);
	};

	if (current >= 0 && current === own) {
		const first = owner.indexOf(own);
		const last = owner.lastIndexOf(own);
		if (links[own].length > 1) removeFromOwn();
		else if (first >= start) fill(first, end, -1);
		else if (last < end) fill(start, last + 1, -1);
		// Out of the middle: what is left would be two pieces
		else fill(first, last + 1, -1);
	} else if (current >= 0) {
		removeFromOwn();
		links[current] = [...links[current], token].sort((a, b) => a - b);
	} else {
		// Only a space between the words, so they are one phrase
		const previous = parts[part - 1]?.text === ' ' ? start - 2 : -1;
		const next = parts[part + 1]?.text === ' ' ? end + 1 : -1;
		if (own >= 0 && owner[previous] === own) fill(previous, end, own);
		else if (own >= 0 && owner[next] === own) fill(start, next, own);
		else {
			removeFromOwn();
			links.push([token]);
			fill(start, end, links.length - 1);
		}
	}
	return writeLine(words, toMix({ text, owner, links }));
}

// --- The whole story ---

/** All lines, titles included */
export function allLines(story: StoryFile): StoryLine[] {
	return [
		story.title,
		...story.chapters.flatMap(({ title, paragraphs }) => [
			...(title ? [title] : []),
			...paragraphs.flat()
		])
	];
}

/** The story without empty paragraphs and without own words that no longer occur */
export function tidyStory(story: StoryFile): StoryFile {
	const { words, ...rest } = story;
	const used = new Set(
		allLines(story).flatMap(({ zh }) =>
			readWords(zh).flatMap(({ raw }) => raw.split('+').flatMap((part) => [part, wordText(part)]))
		)
	);
	const kept = Object.entries(words ?? {}).filter(([word]) => used.has(word));
	return {
		...rest,
		...(kept.length > 0 ? { words: Object.fromEntries(kept) } : {}),
		chapters: story.chapters.map((chapter) => ({
			...chapter,
			paragraphs: chapter.paragraphs.filter((paragraph) => paragraph.length > 0)
		}))
	};
}

// --- Pasting ---

/** A pasted text as sentences. Every line of it is a paragraph. */
export function splitSentences(text: string): string[][] {
	return text
		.split(/\n+/)
		.map((paragraph) => paragraph.match(/[^。！？!?]+(?:[。！？!?]+[”’"]*)?/g) ?? [])
		.map((sentences) => sentences.map((sentence) => sentence.trim()).filter(Boolean))
		.filter((sentences) => sentences.length > 0);
}
