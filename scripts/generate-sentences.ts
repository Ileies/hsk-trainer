import { Database } from 'bun:sqlite';
import { getDatabasePath } from '#lib/server/db/path.js';
import { drizzle } from 'drizzle-orm/bun-sqlite';
import { vocabulary } from '../src/lib/server/db/schema';
import { isNull, eq } from 'drizzle-orm';
import OpenAI from 'openai';
import { AI_MODEL, resolveOpenAIKey } from '#lib/server/ai-config.js';
import {
	buildSentencePrompt,
	parseSentences,
	type SentenceWord
} from '#lib/server/sentence-prompt.js';

const CONCURRENCY = 20;
const MAX_RETRIES = 3;
const LIMIT_ARG = process.argv.indexOf('--limit');
const LIMIT_N = LIMIT_ARG !== -1 ? parseInt(process.argv[LIMIT_ARG + 1] ?? '10') : null;

const key = resolveOpenAIKey(process.env);
if (!key) {
	console.error('OPENAI_API_KEY not set');
	process.exit(1);
}
console.log(`Using model ${AI_MODEL}`);

const openai = new OpenAI({ apiKey: key, timeout: 30_000 });
const db = drizzle(new Database(getDatabasePath()));

async function generateForWord(
	word: SentenceWord,
	attempt = 1
): Promise<{ data: string; error: null } | { data: null; error: string }> {
	try {
		const response = await openai.responses.create({
			model: AI_MODEL,
			store: false,
			service_tier: 'flex',
			// Without this the model reasons first and can use up most of max_output_tokens.
			reasoning: { effort: 'none' },
			input: buildSentencePrompt(word),
			max_output_tokens: 450
		});

		const text = response.output_text ?? '';
		const parsed = parseSentences(text, word);
		if (!parsed) throw new Error(`Bad format: ${text.slice(0, 200)}`);

		return { data: parsed, error: null };
	} catch (err) {
		const msg = err instanceof Error ? err.message : String(err);
		if (attempt < MAX_RETRIES) {
			const is429 = msg.includes('429') || msg.toLowerCase().includes('rate limit');
			await Bun.sleep(is429 ? 10_000 * attempt : 500 * attempt);
			return generateForWord(word, attempt + 1);
		}
		return { data: null, error: `(attempt ${attempt}) ${msg}` };
	}
}

async function main() {
	const allWords = await db
		.select({
			id: vocabulary.id,
			hanzi: vocabulary.hanzi,
			pinyin: vocabulary.pinyin,
			english: vocabulary.english,
			hskLevel: vocabulary.hskLevel
		})
		.from(vocabulary)
		.where(isNull(vocabulary.exampleSentences));

	const words = LIMIT_N !== null ? allWords.slice(0, LIMIT_N) : allWords;

	console.log(`${words.length} words to process`);
	if (words.length === 0) {
		console.log('Nothing to do.');
		return;
	}

	let done = 0;
	let failed = 0;
	const failedWords: Array<{ word: string; reason: string }> = [];
	const startTime = Date.now();
	const queue = [...words];

	function printSummary() {
		const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
		console.log(`\n\nFinished in ${elapsed}s: ${done} updated, ${failed} failed`);
		if (failedWords.length > 0) {
			console.log('\nFailed words:');
			for (const { word, reason } of failedWords) console.log(`  ${word}: ${reason}`);
		}
	}

	process.on('SIGINT', () => {
		printSummary();
		process.exit(1);
	});

	function progress() {
		const elapsed = ((Date.now() - startTime) / 1000).toFixed(0);
		const total = done + failed;
		const pct = ((total / words.length) * 100).toFixed(1);
		const ratePerSec = total / Math.max(1, (Date.now() - startTime) / 1000);
		const remaining = Math.ceil((words.length - total) / Math.max(0.1, ratePerSec));
		process.stdout.write(
			`\r${total}/${words.length} (${pct}%) — ${failed} failed — ${elapsed}s elapsed — ~${remaining}s left   `
		);
	}

	async function worker() {
		while (queue.length > 0) {
			const word = queue.shift()!;
			const { data: exampleSentences, error } = await generateForWord(word);

			if (exampleSentences) {
				await db.update(vocabulary).set({ exampleSentences }).where(eq(vocabulary.id, word.id));
				done++;
			} else {
				failed++;
				failedWords.push({ word: `${word.hanzi} (id=${word.id})`, reason: error });
				process.stderr.write(`\nFAILED ${word.hanzi} (id=${word.id}): ${error}\n`);
			}

			progress();
		}
	}

	await Promise.all(Array.from({ length: CONCURRENCY }, worker));
	printSummary();
}

main().catch((err) => {
	console.error(err);
	process.exit(1);
});
