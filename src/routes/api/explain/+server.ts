import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { db } from '#lib/server/db/index.js';
import { explains, explainsCache, explainsUsers, vocabulary } from '#lib/server/db/schema.js';
import { and, asc, eq, gte, like, ne, sql } from 'drizzle-orm';
import type { TextStreamMessage } from '#lib/api.js';
import { buildExplainPrompt, PROMPT_CHANGED_AT } from '#lib/server/explain-prompt.js';
import { streamText } from '#lib/server/openai.js';
import { createLogger, elapsedMs } from '#lib/server/logger.js';

const log = createLogger('api.explain');

const MAX_ANSWER_LENGTH = 100;
const MAX_TYPED_WORDS = 5;
const MAX_RELATED_PER_CHARACTER = 4;

type Word = typeof vocabulary.$inferSelect;
type Saved = { explanation: string; createdAt: Date };

/** An explanation written with the current prompt, by anyone, for the same word and answer. */
async function findSaved(vocabId: number, typed: string): Promise<Saved | undefined> {
	const [saved] = typed
		? await db
				.select({ explanation: explains.explanation, createdAt: explains.createdAt })
				.from(explains)
				.where(
					and(
						eq(explains.vocabularyId, vocabId),
						eq(explains.userAnswer, typed),
						gte(explains.createdAt, PROMPT_CHANGED_AT)
					)
				)
				.limit(1)
		: await db
				.select({ explanation: explainsCache.explanation, createdAt: explainsCache.createdAt })
				.from(explainsCache)
				.where(
					and(eq(explainsCache.vocabId, vocabId), gte(explainsCache.createdAt, PROMPT_CHANGED_AT))
				)
				.limit(1);
	return saved;
}

/** Store the explanation (replacing one from an older prompt) and add it to the user's history. */
async function save(userId: number, word: Word, typed: string, saved: Saved) {
	if (!typed) {
		await db
			.insert(explainsCache)
			.values({ vocabId: word.id, ...saved })
			.onConflictDoUpdate({ target: explainsCache.vocabId, set: saved });
	}

	const content = { hanzi: word.hanzi, pinyin: word.pinyin, english: word.english, ...saved };
	const [{ id }] = await db
		.insert(explains)
		.values({ vocabularyId: word.id, userAnswer: typed, ...content })
		.onConflictDoUpdate({ target: [explains.vocabularyId, explains.userAnswer], set: content })
		.returning({ id: explains.id });

	await db.insert(explainsUsers).values({ explainId: id, userId }).onConflictDoNothing();
}

/** Vocabulary the model can refer to: what the typed text means, and words built from the same parts. */
async function findContext(word: Word, typed: string) {
	const select = {
		id: vocabulary.id,
		hanzi: vocabulary.hanzi,
		pinyin: vocabulary.pinyin,
		english: vocabulary.english
	};

	const typedPlain = typed.replace(/v/g, 'u').replace(/[\s']/g, '');
	const typedWords = typedPlain
		? await db
				.select(select)
				.from(vocabulary)
				.where(
					and(
						ne(vocabulary.id, word.id),
						sql`replace(replace(${vocabulary.pinyinPlain}, ' ', ''), '''', '') = ${typedPlain}`
					)
				)
				.orderBy(asc(vocabulary.hskLevel))
				.limit(MAX_TYPED_WORDS)
		: [];

	const characters = new Set(word.hanzi.match(/\p{Script=Han}/gu));
	const related = await Promise.all(
		[...characters].map((character) =>
			db
				.select(select)
				.from(vocabulary)
				.where(and(ne(vocabulary.id, word.id), like(vocabulary.hanzi, `%${character}%`)))
				.orderBy(asc(vocabulary.hskLevel))
				.limit(MAX_RELATED_PER_CHARACTER)
		)
	);
	const relatedWords = [...new Map(related.flat().map((w) => [w.id, w])).values()];

	return { typedWords, relatedWords };
}

/** Explain a word, or the mistake in the typed answer. Streams `TextStreamMessage` lines. */
export const POST: RequestHandler = async ({ request, locals }) => {
	if (!locals.user) error(401, 'Unauthorized');
	const userId = locals.user.id;
	const started = performance.now();

	const { wordId, userAnswer } = await request.json();
	if (!Number.isInteger(wordId)) error(400, 'Invalid word ID');
	const typed = typeof userAnswer === 'string' ? userAnswer.trim().toLowerCase() : '';
	if (typed.length > MAX_ANSWER_LENGTH) error(400, 'Answer is too long');

	const [word] = await db.select().from(vocabulary).where(eq(vocabulary.id, wordId)).limit(1);
	if (!word) error(404, 'Word not found');

	const saved = await findSaved(word.id, typed);
	// No flex tier here: the user is watching, so the first words have to arrive quickly.
	const pieces = saved
		? [saved.explanation]
		: await streamText('explain', {
				...buildExplainPrompt({ word, typed, ...(await findContext(word, typed)) }),
				reasoning: { effort: 'low' }
			});

	const encoder = new TextEncoder();
	let connected = true;

	const body = new ReadableStream<Uint8Array>({
		async start(controller) {
			// When the user moves on to the next word, the explanation is still finished and saved.
			const send = (message: TextStreamMessage) => {
				if (!connected) return;
				try {
					controller.enqueue(encoder.encode(JSON.stringify(message) + '\n'));
				} catch {
					connected = false;
				}
			};

			try {
				let explanation = '';
				for await (const text of pieces) {
					explanation += text;
					send({ text });
				}
				explanation = explanation.trim();

				await save(userId, word, typed, saved ?? { explanation, createdAt: new Date() });
				send({ done: true });
				log.info('explanation ready', {
					wordId,
					blank: !typed,
					source: saved ? 'saved' : 'ai',
					chars: explanation.length,
					connected,
					ms: elapsedMs(started)
				});
			} catch (err) {
				// The response has already started, so the failure can only be reported inside of it.
				log.error('explanation failed after the response started', { wordId, err });
				send({ error: 'The explanation was interrupted' });
			}

			if (connected) controller.close();
		},
		cancel() {
			connected = false;
		}
	});

	return new Response(body, {
		headers: {
			'content-type': 'application/x-ndjson; charset=utf-8',
			'cache-control': 'no-store',
			// nginx collects proxied responses by default, which would undo the streaming
			'x-accel-buffering': 'no'
		}
	});
};
