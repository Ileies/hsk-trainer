import type { RequestHandler } from './$types';
import { error } from '@sveltejs/kit';
import { db } from '#lib/server/db/index.js';
import { userStoryProgress } from '#lib/server/db/schema.js';
import { chapterCount } from '#lib/server/stories/index.js';

/** Mark a chapter as finished. */
export const POST: RequestHandler = async ({ request, locals }) => {
	if (!locals.user) error(401, 'Unauthorized');

	const { storyId, chapter } = await request.json();
	if (typeof storyId !== 'string' || !Number.isInteger(chapter)) error(400, 'Invalid payload');
	if (chapter < 0 || chapter >= chapterCount(storyId)) error(404, 'Chapter not found');

	await db
		.insert(userStoryProgress)
		.values({ userId: locals.user.id, storyId, chapter })
		.onConflictDoNothing();

	return Response.json({ ok: true });
};
