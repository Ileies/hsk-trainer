/** What to do with a person that RizinOS has identified. No I/O here, so that the rules can be tested. */
export type LoginFacts = {
	/** The user this RizinOS account is connected to. */
	connectedUserId: number | null;
	/** Who was signed in when the login was started: they want to connect the accounts. */
	signedInUserId: number | null;
	/** The address RizinOS has proven, see `provenEmail`. */
	email: string | null;
	/** The user with this address. */
	emailUserId: number | null;
	/** The signed-in user, or else the one with this address, has a different RizinOS account. */
	hasOtherAccount: boolean;
};

export type LoginDecision =
	| { action: 'sign-in'; userId: number }
	| { action: 'connect'; userId: number }
	| { action: 'keep' }
	| { action: 'create'; email: string }
	| { action: 'refuse'; reason: RizinosMessage };

/**
 * An existing user with the same address is connected without asking. An account here belongs to
 * whoever reads the mailbox, and that is what RizinOS has proven. Do not copy this for a provider
 * that is not ours.
 */
export function decideLogin(facts: LoginFacts): LoginDecision {
	const { connectedUserId, signedInUserId, email, emailUserId } = facts;

	if (signedInUserId !== null) {
		if (connectedUserId === signedInUserId) return { action: 'keep' };
		if (connectedUserId !== null) return { action: 'refuse', reason: 'taken' };
		if (facts.hasOtherAccount) return { action: 'refuse', reason: 'other' };
		return { action: 'connect', userId: signedInUserId };
	}

	if (connectedUserId !== null) return { action: 'sign-in', userId: connectedUserId };
	// Whoever reads the mailbox can sign in to the account by email, so the address must be theirs.
	if (!email) return { action: 'refuse', reason: 'unverified' };
	if (emailUserId === null) return { action: 'create', email };
	if (facts.hasOtherAccount) return { action: 'refuse', reason: 'occupied' };
	return { action: 'connect', userId: emailUserId };
}

/** The address in the spelling of `users.email`, or null if RizinOS does not vouch for it. */
export function provenEmail(profile: { email?: string; email_verified?: boolean }): string | null {
	if (profile.email_verified !== true) return null;
	return profile.email?.trim().toLowerCase() || null;
}

/** Shown on the login page or in the settings, which get the key as `?rizinos=`. */
export const RIZINOS_MESSAGES = {
	connected: 'Your RizinOS account is connected. You can use it to sign in from now on.',
	denied: 'You did not allow the login with RizinOS.',
	expired: 'The login with RizinOS has expired. Please try again.',
	failed: 'The login with RizinOS did not work. Please try again.',
	unavailable: 'RizinOS cannot be reached at the moment. Please try again later.',
	unverified:
		'RizinOS has not confirmed your email address yet. Sign in with your email here, then connect RizinOS in the settings.',
	occupied:
		'The account with your email address is connected to a different RizinOS account. Sign in with your email, then disconnect it in the settings.',
	taken: 'This RizinOS account is already connected to another HSK Trainer account.',
	other: 'Your account is already connected to a different RizinOS account. Disconnect it first.'
} as const;

export type RizinosMessage = keyof typeof RIZINOS_MESSAGES;

/** The message for a `?rizinos=` parameter, null for anything unknown. */
export function rizinosMessage(key: string | null): { ok: boolean; text: string } | null {
	if (!key || !Object.hasOwn(RIZINOS_MESSAGES, key)) return null;
	return { ok: key === 'connected', text: RIZINOS_MESSAGES[key as RizinosMessage] };
}
