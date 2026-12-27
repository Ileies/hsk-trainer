import { randomBytes } from 'node:crypto';
import * as oidc from 'openid-client';
import { and, eq } from 'drizzle-orm';
import { RIZINOS_CLIENT_ID, RIZINOS_CLIENT_SECRET } from '$app/env/private';
import { db } from '#lib/server/db/index.js';
import { userIdentities, users } from '#lib/server/db/schema.js';
import { createLogger } from '#lib/server/logger.js';
import { decideLogin, normalizeEmail, type LoginDecision } from '#lib/server/rizinos-login.js';

// "Login with RizinOS": RizinOS is an OpenID Connect provider, this app is one of its clients.
// Guide for app developers: apps/backend/docs/oauth-provider.md in the RizinOS repository.

const log = createLogger('rizinos');

const clientId = RIZINOS_CLIENT_ID.trim();
const clientSecret = RIZINOS_CLIENT_SECRET.trim();
/** Stored with every connected account, so it must never change. */
export const ISSUER = 'https://api.rizinos.com';

export const LOGIN_COOKIE = 'rizinos_login';
export const LOGIN_PATH = '/auth/rizinos';
/** RizinOS keeps an open approval page for as long. */
export const LOGIN_DURATION_MS = 30 * 60 * 1000;
const MAX_LOGINS = 20_000;

/** Without credentials the button is hidden and the routes answer 404. */
export const rizinosEnabled = clientId !== '' && clientSecret !== '';

let discovered: Promise<oidc.Configuration> | undefined;

/** The provider's endpoints and keys, read from the issuer on the first login. */
function provider(): Promise<oidc.Configuration> {
	discovered ??= oidc
		.discovery(
			new URL(ISSUER),
			clientId,
			{ id_token_signed_response_alg: 'RS256' },
			oidc.ClientSecretBasic(clientSecret),
			{ timeout: 10 }
		)
		.then((config) => {
			// Also check the signature of the ID token. New keys are loaded when they are needed.
			oidc.enableNonRepudiationChecks(config);
			return config;
		});
	// A failure must not stick: the next login tries again.
	discovered.catch(() => (discovered = undefined));
	return discovered;
}

/** A login on its way to RizinOS and back. The answer is checked against it. */
type PendingLogin = {
	state: string;
	nonce: string;
	verifier: string;
	callback: string;
	/** Who was signed in at the start, to connect the accounts. */
	userId: number | null;
	expires: number;
};

const pending = new Map<string, PendingLogin>();

/** Returns the address at RizinOS, and the id of the login for the cookie. */
export async function startLogin(
	origin: string,
	userId: number | null
): Promise<{ id: string; url: URL }> {
	const config = await provider();
	const login: PendingLogin = {
		state: oidc.randomState(),
		nonce: oidc.randomNonce(),
		verifier: oidc.randomPKCECodeVerifier(),
		callback: `${origin}${LOGIN_PATH}/callback`,
		userId,
		expires: Date.now() + LOGIN_DURATION_MS
	};

	// The oldest come first, and all of them live equally long.
	for (const [id, { expires }] of pending) {
		if (expires > Date.now() && pending.size < MAX_LOGINS) break;
		pending.delete(id);
	}
	const id = randomBytes(32).toString('hex');
	pending.set(id, login);

	const url = oidc.buildAuthorizationUrl(config, {
		redirect_uri: login.callback,
		scope: 'openid profile email',
		state: login.state,
		nonce: login.nonce,
		code_challenge: await oidc.calculatePKCECodeChallenge(login.verifier),
		code_challenge_method: 'S256'
	});
	return { id, url };
}

/** The login of this browser. It can be taken once. */
export function takeLogin(id: string | undefined): PendingLogin | null {
	const login = id ? pending.get(id) : undefined;
	if (!login) return null;
	pending.delete(id!);
	return login.expires > Date.now() ? login : null;
}

type Person = { iss: string; sub: string; email: string };

/**
 * Who has signed in. The library checks state and issuer of the answer, exchanges the code, and
 * checks the ID token: signature, issuer, audience, expiry and nonce. RizinOS vouches for the
 * address, so `email_verified` is not checked. An answer without an address is broken.
 */
export async function readAnswer(login: PendingLogin, search: string): Promise<Person> {
	const config = await provider();
	const tokens = await oidc.authorizationCodeGrant(config, new URL(search, login.callback), {
		expectedState: login.state,
		expectedNonce: login.nonce,
		pkceCodeVerifier: login.verifier,
		idTokenExpected: true
	});
	const { iss, sub } = tokens.claims()!;
	const profile = await oidc.fetchUserInfo(config, tokens.access_token, sub);
	const email = normalizeEmail(profile.email ?? '');
	if (!email) throw new Error('UserInfo has no email');
	return { iss, sub, email };
}

/** The user pressed "no" at RizinOS. */
export function isDenied(error: unknown): boolean {
	return error instanceof oidc.AuthorizationResponseError && error.error === 'access_denied';
}

/** Decides what the login means and stores it. */
export function applyLogin(
	person: Person,
	signedInUserId: number | null
): { decision: LoginDecision; userId: number | null } {
	const { iss, sub, email } = person;

	return db.transaction((tx) => {
		const connected = tx
			.select({ userId: userIdentities.userId })
			.from(userIdentities)
			.where(and(eq(userIdentities.iss, iss), eq(userIdentities.sub, sub)))
			.get();
		const sameEmail = tx.select({ id: users.id }).from(users).where(eq(users.email, email)).get();
		const emailUserId = sameEmail?.id ?? null;
		const candidate = signedInUserId ?? emailUserId;
		const own =
			candidate !== null && tx.select().from(userIdentities).where(ofUser(iss, candidate)).get();

		const decision = decideLogin({
			connectedUserId: connected?.userId ?? null,
			signedInUserId,
			email,
			emailUserId,
			hasOtherAccount: !!own && own.sub !== sub
		});

		switch (decision.action) {
			case 'sign-in':
				return { decision, userId: decision.userId };
			case 'connect':
				tx.insert(userIdentities).values({ iss, sub, userId: decision.userId }).run();
				log.info('account connected', {
					userId: decision.userId,
					by: signedInUserId === null ? 'email' : 'settings'
				});
				return { decision, userId: decision.userId };
			case 'create': {
				const user = tx.insert(users).values({ email: decision.email }).returning().get();
				tx.insert(userIdentities).values({ iss, sub, userId: user.id }).run();
				log.info('new user created', { userId: user.id });
				return { decision, userId: user.id };
			}
			default:
				return { decision, userId: signedInUserId };
		}
	});
}

function ofUser(iss: string, userId: number) {
	return and(eq(userIdentities.iss, iss), eq(userIdentities.userId, userId));
}

export function isConnected(userId: number): boolean {
	return !!db.select().from(userIdentities).where(ofUser(ISSUER, userId)).get();
}

export function disconnect(userId: number) {
	const removed = db.delete(userIdentities).where(ofUser(ISSUER, userId)).returning().all();
	if (removed.length) log.info('account disconnected', { userId });
}
