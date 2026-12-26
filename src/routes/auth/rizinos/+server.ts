import { error, redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import {
	ISSUER,
	LOGIN_COOKIE,
	LOGIN_DURATION_MS,
	LOGIN_PATH,
	rizinosEnabled,
	startLogin
} from '#lib/server/rizinos.js';
import { createLogger } from '#lib/server/logger.js';

const log = createLogger('rizinos');

/** Sends the browser to RizinOS: to sign in, or to connect the accounts if somebody is signed in. */
export const GET: RequestHandler = async ({ url, locals, cookies }) => {
	if (!rizinosEnabled) error(404, 'Not found');

	const login = await startLogin(url.origin, locals.user?.id ?? null).catch((err) => {
		log.error('login could not be started', { err });
		return null;
	});
	if (!login) redirect(303, `${locals.user ? '/settings' : '/login'}?rizinos=unavailable`);

	cookies.set(LOGIN_COOKIE, login.id, {
		path: LOGIN_PATH,
		httpOnly: true,
		secure: url.protocol === 'https:',
		sameSite: 'lax',
		maxAge: LOGIN_DURATION_MS / 1000
	});
	redirect(303, login.url.href, { external: [ISSUER] });
};
