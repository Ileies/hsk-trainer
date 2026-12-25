import type { Actions } from './$types';
import { db } from '#lib/server/db/index.js';
import { userStoryProgress, userStoryWord, userWordState } from '#lib/server/db/schema.js';
import { eq } from 'drizzle-orm';
import { createLogger } from '#lib/server/logger.js';

const log = createLogger('settings');

export const actions: Actions = {
	reset: async ({ locals }) => {
		const userId = locals.user!.id;
		const deleted = await db
			.delete(userWordState)
			.where(eq(userWordState.userId, userId))
			.returning({ vocabId: userWordState.vocabId });
		await db.delete(userStoryWord).where(eq(userStoryWord.userId, userId));
		await db.delete(userStoryProgress).where(eq(userStoryProgress.userId, userId));
		log.warn('user progress reset', { userId, rows_deleted: deleted.length });
	}
};
