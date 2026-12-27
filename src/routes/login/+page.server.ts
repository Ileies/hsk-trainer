import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { db } from '#lib/server/db/index.js';
import { users, authTokens } from '#lib/server/db/schema.js';
import { desc, eq } from 'drizzle-orm';
import { createSession, generateToken, generatePin, TOKEN_DURATION_MS } from '#lib/server/auth.js';
import { createAttemptLimit } from '#lib/server/attempt-limit.js';
import { sendMagicLink } from '#lib/server/email.js';
import { rizinosEnabled } from '#lib/server/rizinos.js';
import { rizinosMessage } from '#lib/server/rizinos-login.js';
import { createLogger } from '#lib/server/logger.js';

const log = createLogger('auth');

/** Per address, not per email sent: otherwise every new email would allow new guesses. */
const pinAttempts = createAttemptLimit(5, TOKEN_DURATION_MS);

export const load: PageServerLoad = async ({ locals, url }) => {
	if (locals.user) redirect(303, '/');
	return {
		rizinos: rizinosEnabled,
		rizinosMessage: rizinosMessage(url.searchParams.get('rizinos')),
		/** Set by /auth/verify */
		linkInvalid: url.searchParams.get('link') === 'invalid'
	};
};

export const actions: Actions = {
	send: async ({ request, url }) => {
		const data = await request.formData();
		const email = ((data.get('email') as string) ?? '').trim().toLowerCase();

		if (!email || !email.includes('@')) {
			log.warn('login rejected: invalid email address');
			return fail(400, { error: 'Please enter a valid email address.', email });
		}

		let [user] = await db.select().from(users).where(eq(users.email, email));
		if (!user) {
			[user] = await db.insert(users).values({ email }).returning();
			log.info('new user created', { userId: user.id });
		}

		const token = generateToken();
		const pin = generatePin();
		const expiresAt = new Date(Date.now() + TOKEN_DURATION_MS);
		await db.insert(authTokens).values({ userId: user.id, token, pin, expiresAt });

		try {
			await sendMagicLink(email, token, pin, url.origin);
		} catch {
			// sendMagicLink already logged the SMTP details
			log.error('login email could not be sent', { userId: user.id });
			return fail(500, {
				error: 'The email could not be sent. Please try again in a few minutes.',
				email
			});
		}

		log.info('login email sent', { userId: user.id });
		return { sent: true, email };
	},

	pin: async ({ request, cookies }) => {
		const data = await request.formData();
		const email = ((data.get('email') as string) ?? '').trim().toLowerCase();
		const pin = ((data.get('pin') as string) ?? '').replace(/\s/g, '');

		if (!pin || !/^\d{6}$/.test(pin)) {
			log.warn('PIN login rejected: malformed PIN');
			return fail(400, {
				sent: true,
				email,
				pinError: 'Please enter the 6-digit PIN from your email.'
			});
		}

		if (!pinAttempts.take(email)) {
			log.warn('PIN login rejected: too many attempts');
			return fail(429, {
				sent: true,
				email,
				pinError: 'Too many wrong PINs. Click the link in the email, or try again in 15 minutes.'
			});
		}

		// Only the newest PIN counts. If all of them did, requesting many would make guessing easier.
		const [row] = await db
			.select({
				tokenId: authTokens.id,
				userId: authTokens.userId,
				pin: authTokens.pin,
				used: authTokens.used,
				expiresAt: authTokens.expiresAt
			})
			.from(authTokens)
			.innerJoin(users, eq(users.id, authTokens.userId))
			.where(eq(users.email, email))
			.orderBy(desc(authTokens.id))
			.limit(1);

		if (!row || row.pin !== pin || row.used || row.expiresAt <= new Date()) {
			log.warn('PIN login rejected: wrong, used or expired PIN');
			return fail(400, {
				sent: true,
				email,
				pinError: 'Invalid or expired PIN. Please use the one from the newest email.'
			});
		}

		pinAttempts.clear(email);
		await db.update(authTokens).set({ used: true }).where(eq(authTokens.id, row.tokenId));

		await createSession(cookies, row.userId);

		log.info('login successful', { userId: row.userId, method: 'pin' });
		redirect(303, '/');
	}
};
