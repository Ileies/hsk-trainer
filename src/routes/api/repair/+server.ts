import { error } from '@sveltejs/kit';
import { ADMIN_MAIL } from '$app/env/private';
import type { RequestHandler } from './$types';
import { db } from '#lib/server/db/index.js';
import { vocabulary } from '#lib/server/db/schema.js';
import { eq } from 'drizzle-orm';
import { generateText } from '#lib/server/openai.js';
import { createLogger } from '#lib/server/logger.js';

const log = createLogger('api.repair');

export const POST: RequestHandler = async ({ request, locals }) => {
	const adminEmail = ADMIN_MAIL;
	if (!adminEmail || locals.user?.email !== adminEmail) {
		log.warn('repair denied: not the admin', { admin_configured: Boolean(adminEmail) });
		error(403, 'Forbidden');
	}

	const { wordId, hanzi, pinyin } = await request.json();

	const text = await generateText('repair', {
		service_tier: 'flex',
		input: `You are writing the English translation for an HSK Chinese flashcard.

Card:
- Hanzi: ${hanzi}
- Pinyin: ${pinyin}

Write a concise dictionary-style translation for this specific word as it appears on its own (not in compounds).

Formatting rules:
- Include only the 1-3 most important standalone meanings. Drop rare, compound-only, or redundant senses.
- Separate meanings with a comma and space (e.g. "to sit, to be seated"). Never use "or", angle brackets, slashes, semicolons, or curly braces.
- Use "to" before verbs (e.g. "to eat", "to go")
- Do not use parentheses for core meanings; parentheses are only for brief grammatical notes (e.g. "(negative prefix)")

Output ONLY a valid JSON object with a single key "english".`
	});

	let corrected: { english: string };
	try {
		corrected = JSON.parse(text);
	} catch {
		log.error('AI returned invalid JSON', { wordId, output: text });
		error(502, 'AI returned invalid JSON');
	}

	if (typeof corrected?.english !== 'string' || !corrected.english.trim()) {
		log.error('AI JSON is missing the "english" field', { wordId, output: text });
		error(502, 'AI returned incomplete data');
	}

	const [before] = await db
		.select({ english: vocabulary.english })
		.from(vocabulary)
		.where(eq(vocabulary.id, wordId));
	await db.update(vocabulary).set({ english: corrected.english }).where(eq(vocabulary.id, wordId));

	log.info('flashcard repaired', {
		wordId,
		hanzi,
		before: before?.english,
		after: corrected.english
	});

	return Response.json(corrected);
};
