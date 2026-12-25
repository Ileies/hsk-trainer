import type { RequestHandler } from './$types';
import { error } from '@sveltejs/kit';
import { db } from '#lib/server/db/index.js';
import { userStoryWord } from '#lib/server/db/schema.js';

const MAX_LENGTH = 100;

/** Save how well the user knows a story word that is not in the vocabulary. */
export const POST: RequestHandler = async ({ request, locals }) => {
	if (!locals.user) error(401, 'Unauthorized');

	const { word, learned, hanziLearned } = await request.json();
	if (typeof word !== 'string' || !word || word.length > MAX_LENGTH) error(400, 'Invalid word');
	if (typeof learned !== 'boolean' || typeof hanziLearned !== 'boolean') {
		error(400, 'Invalid payload');
	}

	await db
		.insert(userStoryWord)
		.values({ userId: locals.user.id, word, learned, hanziLearned })
		.onConflictDoUpdate({
			target: [userStoryWord.userId, userStoryWord.word],
			set: { learned, hanziLearned }
		});

	return Response.json({ ok: true });
};
