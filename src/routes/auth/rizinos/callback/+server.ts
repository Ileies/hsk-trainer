import { error, redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { createSession } from '#lib/server/auth.js';
import {
	applyLogin,
	isDenied,
	LOGIN_COOKIE,
	LOGIN_PATH,
	readAnswer,
	rizinosEnabled,
	takeLogin
} from '#lib/server/rizinos.js';
import type { RizinosMessage } from '#lib/server/rizinos-login.js';
import { createLogger } from '#lib/server/logger.js';

const log = createLogger('rizinos');

/** RizinOS sends the browser back to this address. */
export const GET: RequestHandler = async ({ url, locals, cookies }) => {
	if (!rizinosEnabled) error(404, 'Not found');

	const login = takeLogin(cookies.get(LOGIN_COOKIE));
	cookies.delete(LOGIN_COOKIE, { path: LOGIN_PATH });

	const back = (message: RizinosMessage): never =>
		redirect(303, `${locals.user ? '/settings' : '/login'}?rizinos=${message}`);

	// Without a login, this answer belongs to one that another browser started. And accounts are only
	// connected for the user who asked for it.
	if (!login || (login.userId !== null && login.userId !== locals.user?.id)) {
		log.warn('answer rejected: no matching login');
		return back('expired');
	}

	const person = await readAnswer(login, url.search).catch((err): RizinosMessage => {
		if (isDenied(err)) return 'denied';
		log.warn('answer rejected', { err });
		return 'failed';
	});
	if (typeof person === 'string') return back(person);

	const { decision, userId } = applyLogin(person, login.userId);
	if (decision.action === 'refuse') {
		log.warn('login rejected', { reason: decision.reason });
		return back(decision.reason);
	}
	if (login.userId !== null) return back('connected');

	await createSession(cookies, userId!);
	log.info('login successful', { userId, method: 'rizinos' });
	redirect(303, '/');
};
