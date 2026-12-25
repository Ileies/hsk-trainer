import { redirect, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { db } from '#lib/server/db/index.js';
import { authTokens } from '#lib/server/db/schema.js';
import { and, eq, gt } from 'drizzle-orm';
import { createSession } from '#lib/server/auth.js';
import { createLogger } from '#lib/server/logger.js';

const log = createLogger('auth');

export const GET: RequestHandler = async ({ url, cookies }) => {
	const token = url.searchParams.get('token');
	if (!token) {
		log.warn('magic link rejected: missing token');
		error(400, 'Missing token');
	}

	const [row] = await db
		.select()
		.from(authTokens)
		.where(
			and(
				eq(authTokens.token, token),
				eq(authTokens.used, false),
				gt(authTokens.expiresAt, new Date())
			)
		)
		.limit(1);

	if (!row) {
		log.warn('magic link rejected: unknown, used or expired token');
		error(400, 'This sign-in link is invalid or has expired. Please request a new one.');
	}

	await db.update(authTokens).set({ used: true }).where(eq(authTokens.id, row.id));

	await createSession(cookies, row.userId);

	log.info('login successful', { userId: row.userId, method: 'magic-link' });
	redirect(303, '/');
};
