import { error } from '@sveltejs/kit';
import { ADMIN_MAIL } from '$app/env/private';
import type { Logger } from '#lib/server/logger.js';

/** Only the admin may change the vocabulary, because all users share it. */
export function requireAdmin(user: App.Locals['user'], log: Logger): void {
	if (!ADMIN_MAIL || user?.email !== ADMIN_MAIL) {
		log.warn('denied: not the admin', { admin_configured: Boolean(ADMIN_MAIL) });
		error(403, 'Forbidden');
	}
}
