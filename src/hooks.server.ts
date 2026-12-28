import type { Handle, HandleServerError, ServerInit } from '@sveltejs/kit/hooks';
import { isRedirect, redirect } from '@sveltejs/kit';
import { ADMIN_MAIL, DATA_DIR, SMTP_FROM, SMTP_HOST } from '$app/env/private';
import { db } from '#lib/server/db/index.js';
import { sessions, users } from '#lib/server/db/schema.js';
import { and, eq, gt } from 'drizzle-orm';
import { SESSION_COOKIE } from '#lib/server/auth.js';
import { AI_MODEL } from '#lib/server/ai-config.js';
import { getOpenAIKey } from '#lib/server/openai.js';
import { rizinosEnabled } from '#lib/server/rizinos.js';
import {
	createLogger,
	elapsedMs,
	requestContext,
	type RequestContext
} from '#lib/server/logger.js';

const log = createLogger('app');

/** Public with everything below them */
const PUBLIC_PATHS = ['/login', '/auth/'];
/** Public, but only exactly this path */
const PUBLIC_PAGES = ['/', '/privacy'];

// The Content-Security-Policy is configured in vite.config.ts, because it needs a nonce per page.
const SECURITY_HEADERS = {
	'cross-origin-opener-policy': 'same-origin',
	'x-frame-options': 'DENY'
};

export const init: ServerInit = () => {
	// Last-resort visibility: without these a crash can leave no trace in the journal.
	process.on('uncaughtException', (err) => {
		log.error('uncaught exception, exiting', { err });
		process.exit(1);
	});
	process.on('unhandledRejection', (reason) => {
		log.error('unhandled promise rejection, exiting', {
			err: reason instanceof Error ? reason : new Error(String(reason))
		});
		process.exit(1);
	});

	const aiKey = getOpenAIKey();
	log.info('server started', {
		node_env: process.env.NODE_ENV,
		data_dir: DATA_DIR || './data',
		ai_model: AI_MODEL,
		ai_key: aiKey ? `OPENAI_API_KEY (${aiKey.length} chars)` : 'MISSING',
		smtp_host: SMTP_HOST || 'MISSING',
		smtp_from: SMTP_FROM || 'unset',
		admin_mail: ADMIN_MAIL ? 'set' : 'unset',
		rizinos_login: rizinosEnabled ? 'on' : 'off'
	});

	if (!aiKey) {
		log.error('OPENAI_API_KEY is not set: all AI features will fail with 503');
	}
	if (!SMTP_HOST) {
		log.warn('SMTP_HOST is not set: login emails cannot be sent');
	}
};

export const handle: Handle = async ({ event, resolve }) => {
	const rid = crypto.randomUUID().slice(0, 8);
	const ctx: RequestContext = {
		rid,
		method: event.request.method,
		path: event.url.pathname
	};
	event.locals.requestId = rid;

	return requestContext.run(ctx, async () => {
		const started = performance.now();

		const logAccess = (status: number) => {
			const level = status >= 500 ? 'error' : status >= 400 ? 'warn' : 'info';
			// Only the pathname: query strings can carry secrets (magic link token).
			log[level]('request', {
				method: ctx.method,
				path: ctx.path,
				route: event.route.id ?? undefined,
				status,
				ms: elapsedMs(started)
			});
		};

		try {
			const sessionId = event.cookies.get(SESSION_COOKIE);

			if (sessionId) {
				const [row] = await db
					.select({ userId: sessions.userId, email: users.email })
					.from(sessions)
					.innerJoin(users, eq(users.id, sessions.userId))
					.where(and(eq(sessions.id, sessionId), gt(sessions.expiresAt, new Date())))
					.limit(1);

				event.locals.user = row ? { id: row.userId, email: row.email } : null;
				if (!row) log.debug('session cookie present but session unknown or expired');
			} else {
				event.locals.user = null;
			}
			ctx.userId = event.locals.user?.id;

			const { pathname } = event.url;
			const isPublic =
				PUBLIC_PAGES.includes(pathname) || PUBLIC_PATHS.some((p) => pathname.startsWith(p));
			if (!event.locals.user && !isPublic) {
				if (event.route.id !== null) redirect(303, '/login');
				// No page has this path. Browsers get the error page, crawlers that probe for files like
				// /.well-known/* a plain answer.
				if (!event.request.headers.get('accept')?.includes('text/html')) {
					logAccess(404);
					return new Response('Not found', { status: 404, headers: SECURITY_HEADERS });
				}
			}

			const response = await resolve(event);
			try {
				response.headers.set('x-request-id', rid);
				for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
					response.headers.set(name, value);
				}
			} catch {
				// immutable headers (e.g. proxied responses): these are not pages
			}
			logAccess(response.status);
			return response;
		} catch (e) {
			logAccess(isRedirect(e) ? e.status : 500);
			throw e;
		}
	});
};

export const handleError: HandleServerError = (input) => {
	const { event } = input;
	const where = {
		method: event.request.method,
		path: event.url.pathname,
		route: event.route.id ?? undefined
	};

	switch (input.kind) {
		case 'unknown':
			// Thrown by our code or a library: this is a bug or an outage, keep the stack.
			log.error('unhandled error', { ...where, err: input.error });
			break;
		case 'app':
			// Thrown with error(status, message): these are the "silent 500s" that used to leave no trace.
			log.warn('request failed with error()', { ...where, message: input.error.message });
			break;
		case 'framework': {
			const { status, message } = input.error;
			const level = status >= 500 ? 'error' : status === 404 ? 'info' : 'warn';
			log[level]('framework error', { ...where, status, message });
			break;
		}
		case 'validation':
			log.warn('validation error', {
				...where,
				message: input.error.message,
				issues: input.issues.length
			});
			break;
	}
};
