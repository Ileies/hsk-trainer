import type { Actions, PageServerLoad } from './$types';
import { db } from '#lib/server/db/index.js';
import { userStoryProgress, userStoryWord, userWordState } from '#lib/server/db/schema.js';
import { eq } from 'drizzle-orm';
import { disconnect, isConnected, rizinosEnabled } from '#lib/server/rizinos.js';
import { rizinosMessage } from '#lib/server/rizinos-login.js';
import { createLogger } from '#lib/server/logger.js';

const log = createLogger('settings');

export const load: PageServerLoad = ({ locals, url }) => {
	const connected = rizinosEnabled && isConnected(locals.user!.id);
	const message = rizinosMessage(url.searchParams.get('rizinos'));
	return {
		rizinos: rizinosEnabled ? { connected } : null,
		// The address still says "connected" after disconnecting.
		rizinosMessage: message?.ok && !connected ? null : message
	};
};

export const actions: Actions = {
	disconnectRizinos: ({ locals }) => {
		disconnect(locals.user!.id);
	},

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
