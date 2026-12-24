import type { RequestHandler } from './$types';
import { error } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { db } from '#lib/server/db/index.js';
import { userWordState, vocabulary } from '#lib/server/db/schema.js';
import { recordAnswer } from '#lib/server/practice.js';
import { isCorrectPinyin } from '#lib/pinyin.js';

/**
 * Grade a typed answer from the review after a chapter.
 * - kind "word": recalled from the meaning, counts like an answer in practice
 * - kind "hanzi": read from the characters, a correct answer marks the characters as known
 */
export const POST: RequestHandler = async ({ request, locals }) => {
	if (!locals.user) error(401, 'Unauthorized');
	const userId = locals.user.id;

	const { vocabId, answer, kind } = await request.json();
	if (!Number.isInteger(vocabId) || typeof answer !== 'string') error(400, 'Invalid payload');
	if (kind !== 'word' && kind !== 'hanzi') error(400, 'Invalid kind');

	const word = await db.select().from(vocabulary).where(eq(vocabulary.id, vocabId)).get();
	if (!word) error(404, 'Word not found');

	const correct = isCorrectPinyin(answer, word.pinyinPlain);
	if (kind === 'word') {
		await recordAnswer(userId, vocabId, correct);
	} else if (correct) {
		const now = new Date();
		const known = { learned: true, hanziLearned: true, hanziLearnedAt: now };
		await db
			.insert(userWordState)
			.values({ userId, vocabId, ...known, learnedAt: now })
			.onConflictDoUpdate({
				target: [userWordState.userId, userWordState.vocabId],
				set: known
			});
	}

	return Response.json({ correct });
};
