#!/usr/bin/env bun
/**
 * Validates every story in src/lib/server/stories/content against the vocabulary database
 * (read-only): markup, unknown words, words above the story's level, translations, questions.
 * The rules are in src/lib/stories/check.ts.
 *
 * Usage: bun scripts/check-stories.ts [story-id] [--glosses] [--links]
 *   --glosses  also list every word with the meaning(s) readers will see
 *   --links    also list every sentence with its links and the words that have none
 */
import { Database } from 'bun:sqlite';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { getDatabasePath } from '#lib/server/db/path.js';
import { checkStory, type Place } from '#lib/stories/check.js';
import type { StoryFile } from '#lib/stories/format.js';
import { buildVocabIndex, type Lexicon } from '#lib/stories/markup.js';
import type { StoryVocab } from '#lib/stories.js';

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
	const report = checkStory(story, vocab, lexicon);

	const same = (a: Place, b: Place) => JSON.stringify(a) === JSON.stringify(b);
	for (const { text, at } of report.problems) {
		const where = report.lines.find((checked) => same(checked.at, at))?.line;
		problems.push(`${id}: ${text}${where ? ` in "${where.zh}" "${where.en}"` : ''}`);
	}

	for (const { line, at, tokens, unlinked } of report.lines) {
		for (const { text, pinyin, gloss } of tokens) {
			const key = `${text} ${pinyin}`;
			glosses.set(key, (glosses.get(key) ?? new Set()).add(gloss));
		}
		if (args.includes('--links') && at.part === 'line') {
			const rest = unlinked.map(({ text }) => text).join(' ');
			console.log(`${line.zh}\n  ${line.en}${rest ? `\n  not linked: ${rest}` : ''}`);
		}
	}

	rows.push({
		id,
		hsk: story.hskLevel,
		chapters: story.chapters.length,
		sentences: report.lines.filter(({ at }) => at.part === 'line').length,
		characters: report.characters,
		words: report.words,
		linked: `${Math.round(report.linkedShare * 100)}% linked`,
		hard: [...report.hardWords].map(([w, n]) => `${w}${n > 1 ? n : ''}`).join(' ')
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
