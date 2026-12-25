import { randomBytes, randomInt } from 'crypto';
import type { Cookies } from '@sveltejs/kit';
import { db } from '#lib/server/db/index.js';
import { sessions } from '#lib/server/db/schema.js';

export const SESSION_COOKIE = 'session';
const SESSION_DURATION_MS = 30 * 24 * 60 * 60 * 1000;
export const TOKEN_DURATION_MS = 15 * 60 * 1000;

export function generateToken(): string {
	return randomBytes(32).toString('hex');
}

export function generatePin(): string {
	return randomInt(100000, 1000000).toString();
}

/** Signs the user in: a new session and its cookie. */
export async function createSession(cookies: Cookies, userId: number) {
	const id = generateToken();
	const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);
	await db.insert(sessions).values({ id, userId, expiresAt });

	cookies.set(SESSION_COOKIE, id, {
		path: '/',
		httpOnly: true,
		secure: false,
		sameSite: 'lax',
		maxAge: SESSION_DURATION_MS / 1000
	});
}
