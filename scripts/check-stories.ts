#!/usr/bin/env bun
/**
 * Validates every story in src/lib/server/stories/content against the vocabulary database
 * (read-only): markup, unknown words, words above the story's level, translations, questions.
 *
 * Usage: bun scripts/check-stories.ts [story-id] [--glosses] [--links]
 *   --glosses  also list every word with the meaning(s) readers will see
 *   --links    also list every sentence with its links and the words that have none
 */
import { Database } from 'bun:sqlite';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { getDatabasePath } from '#lib/server/db/path.js';
import {
	buildVocabIndex,
	parseSentence,
	parseTranslation,
	type Lexicon
} from '#lib/server/stories/markup.js';
import type { StoryFile, StoryLine } from '#lib/server/stories/format.js';
import type { StoryToken, StoryVocab } from '#lib/stories.js';

/**
 * Share of running words that may be harder than the story's level. They are always glossed.
 * Level 6 has more room: its word list ends there, but real prose does not.
 */
const maxHardShare = (hskLevel: number) => (hskLevel === 6 ? 0.2 : 0.125);
const MAX_GLOSS_LENGTH = 22;
/** Share of the Chinese words, without grammar words, that the translation must link to. */
const MIN_LINKED_SHARE = 0.8;

const DIR = join(import.meta.dir, '../src/lib/server/stories');
const args = process.argv.slice(2);
const only = args.find((a) => !a.startsWith('--'));

const db = new Database(getDatabasePath(), { readonly: true });
const vocab = buildVocabIndex(
	db
		.query('SELECT id, hanzi, pinyin, english, hsk_level AS hskLevel FROM vocabulary')
		.all() as StoryVocab[]
);
const lexicon: Lexicon = JSON.parse(readFileSync(join(DIR, 'lexicon.json'), 'utf8'));

const problems: string[] = [];
const glosses = new Map<string, Set<string>>();
const rows: Record<string, unknown>[] = [];

for (const file of readdirSync(join(DIR, 'content')).sort()) {
	const id = file.replace(/\.json$/, '');
	if (only && id !== only) continue;
	const story: StoryFile = JSON.parse(readFileSync(join(DIR, 'content', file), 'utf8'));
	const words = { ...lexicon, ...story.words };
	const problem = (text: string) => problems.push(`${id}: ${text}`);

	let running = 0;
	let hard = 0;
	let characters = 0;
	let sentences = 0;
	let linkable = 0;
	let linked = 0;
	const hardWords = new Map<string, number>();
	const seen = new Map<string, number>();

	const checkLinks = (line: StoryLine, tokens: StoryToken[]) => {
		let mix;
		try {
			({ mix } = parseTranslation(line.en, tokens));
		} catch (err) {
			return problem(`${err instanceof Error ? err.message : err} in "${line.en}"`);
		}
		const linkedTokens = new Set(mix.flatMap((part) => part.tokens));
		if (linkedTokens.size === 0) problem(`no links in "${line.en}"`);
		if (/[,;:!?]\p{L}/u.test(mix.map((part) => part.text).join(''))) {
			problem(`no space after a mark in "${line.en}"`);
		}
		mix.forEach(({ text, tokens: own }, i) => {
			if (own.length === 0) return;
			const before = mix[i - 1]?.text.at(-1) ?? '';
			const after = mix[i + 1]?.text[0] ?? '';
			if (/\p{L}/u.test(before + after)) problem(`link inside a word: "${text}" in "${line.en}"`);
		});
		// Meanings in square brackets mark grammar words, which English has no word for
		const content = tokens.map((t, i) => ({ t, i })).filter(({ t }) => !t.gloss.startsWith('['));
		const missing = content.filter(({ i }) => !linkedTokens.has(i));
		linkable += content.length;
		linked += content.length - missing.length;
		if (args.includes('--links')) {
			const rest = missing.map(({ t }) => t.text).join(' ');
			console.log(`${line.zh}\n  ${line.en}${rest ? `\n  not linked: ${rest}` : ''}`);
		}
	};

	const check = (line: StoryLine, isText: boolean) => {
		if (!line.en.trim()) problem(`no translation for "${line.zh}"`);
		if (/[—–]/.test(line.zh + line.en)) problem(`dash in "${line.zh}"`);
		let tokens;
		try {
			tokens = parseSentence(line.zh, vocab, words);
		} catch (err) {
			return problem(`${err instanceof Error ? err.message : err} in "${line.zh}"`);
		}
		if (isText && !/[。！？…：][”’]*$/.test(line.zh.trim())) problem(`no final mark: "${line.zh}"`);
		if (isText) checkLinks(line, tokens);
		for (const token of tokens) {
			const isName = /^\p{Lu}/u.test(token.pinyin) && token.vocabIds.length === 0;
			const key = `${token.text} ${token.pinyin}`;
			if (!glosses.has(key)) glosses.set(key, new Set());
			glosses.get(key)!.add(token.gloss);
			if (!token.gloss && !isName) problem(`no meaning for "${token.text}"`);
			if (token.gloss.length > MAX_GLOSS_LENGTH) problem(`long meaning "${token.gloss}"`);
			if (!isText) continue;
			running++;
			characters += token.text.length;
			seen.set(token.text, (seen.get(token.text) ?? 0) + 1);
			const level = Math.max(0, ...token.vocab.map((w) => w.hskLevel));
			if (!isName && (level > story.hskLevel || token.vocab.length === 0)) {
				hard++;
				hardWords.set(token.text, (hardWords.get(token.text) ?? 0) + 1);
			}
		}
	};

	check(story.title, false);
	if (!(story.hskLevel >= 1 && story.hskLevel <= 6)) problem('invalid hskLevel');
	for (const chapter of story.chapters) {
		if (chapter.title) check(chapter.title, false);
		else if (story.chapters.length > 1) problem('chapter without a title');
		for (const line of chapter.paragraphs.flat()) {
			sentences++;
			check(line, true);
		}
		if (chapter.questions.length === 0) problem('chapter without questions');
		for (const q of chapter.questions) {
			if (!q.options[q.answer]) problem(`question without a valid answer: "${q.question}"`);
			if (new Set(q.options).size !== q.options.length)
				problem(`same option twice: "${q.question}"`);
		}
	}
	if (hard / running > maxHardShare(story.hskLevel)) {
		problem(`${((hard / running) * 100).toFixed(1)}% of the words are above HSK ${story.hskLevel}`);
	}
	if (linked / linkable < MIN_LINKED_SHARE) {
		problem(`only ${((linked / linkable) * 100).toFixed(1)}% of the words are linked`);
	}
	rows.push({
		id,
		hsk: story.hskLevel,
		chapters: story.chapters.length,
		sentences,
		characters,
		words: seen.size,
		linked: `${Math.round((linked / linkable) * 100)}% linked`,
		hard: [...hardWords].map(([w, n]) => `${w}${n > 1 ? n : ''}`).join(' ')
	});
}

if (args.includes('--glosses')) {
	console.log([...glosses].map(([word, set]) => `${word}: ${[...set].join(' / ')}`).join('\n'));
}
for (const row of rows.sort((a, b) => Number(a.hsk) - Number(b.hsk))) {
	console.log(Object.values(row).join(' | '));
}
console.log(
	`${rows.length} stories, ${rows.reduce((n, r) => n + Number(r.sentences), 0)} sentences, ` +
		`${rows.reduce((n, r) => n + Number(r.characters), 0)} characters`
);
if (problems.length > 0) {
	console.error(`\n${problems.length} problem(s):\n${problems.join('\n')}`);
	process.exit(1);
}
