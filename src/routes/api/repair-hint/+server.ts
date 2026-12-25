import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { eq } from 'drizzle-orm';
import { db } from '#lib/server/db/index.js';
import { vocabulary } from '#lib/server/db/schema.js';
import { requireAdmin } from '#lib/server/admin.js';
import { generateText } from '#lib/server/openai.js';
import { buildSentencePrompt, parseSentences } from '#lib/server/sentence-prompt.js';
import { createLogger } from '#lib/server/logger.js';

const log = createLogger('api.repair-hint');

const MAX_ATTEMPTS = 3;

/** Replace the example sentences of a word with new ones. */
export const POST: RequestHandler = async ({ request, locals }) => {
	requireAdmin(locals.user, log);

	const { wordId } = await request.json();
	if (!Number.isInteger(wordId)) error(400, 'Invalid word ID');

	const [word] = await db.select().from(vocabulary).where(eq(vocabulary.id, wordId)).limit(1);
	if (!word) error(404, 'Word not found');

	for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
		// No flex tier here: the user is waiting for the new hint.
		const reply = await generateText('repair-hint', {
			input: buildSentencePrompt(word, word.exampleSentences),
			reasoning: { effort: 'low' }
		});

		const exampleSentences = parseSentences(reply, word);
		if (exampleSentences) {
			await db.update(vocabulary).set({ exampleSentences }).where(eq(vocabulary.id, wordId));
			log.info('hint repaired', {
				wordId,
				hanzi: word.hanzi,
				attempt,
				before: word.exampleSentences,
				after: exampleSentences
			});
			return Response.json({ exampleSentences });
		}
		log.warn('AI sentences rejected', { wordId, hanzi: word.hanzi, attempt, output: reply });
	}

	error(502, 'AI returned unusable sentences');
};
