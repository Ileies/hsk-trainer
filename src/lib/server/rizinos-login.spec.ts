import { describe, expect, it } from 'vitest';
import { decideLogin, provenEmail, rizinosMessage, type LoginFacts } from './rizinos-login';

const facts = (change: Partial<LoginFacts> = {}): LoginFacts => ({
	connectedUserId: null,
	signedInUserId: null,
	hasOtherAccount: false,
	email: 'ada@example.com',
	emailTaken: false,
	...change
});

describe('decideLogin, signed out', () => {
	it('signs in the connected user, whatever the address says', () => {
		const expected = { action: 'sign-in', userId: 7 };
		expect(decideLogin(facts({ connectedUserId: 7 }))).toEqual(expected);
		expect(decideLogin(facts({ connectedUserId: 7, email: null }))).toEqual(expected);
		expect(decideLogin(facts({ connectedUserId: 7, emailTaken: true }))).toEqual(expected);
	});

	it('creates a user for a new, proven address', () => {
		expect(decideLogin(facts())).toEqual({ action: 'create', email: 'ada@example.com' });
	});

	it('never takes over an existing user because the address is the same', () => {
		expect(decideLogin(facts({ emailTaken: true }))).toEqual({
			action: 'refuse',
			reason: 'exists'
		});
	});

	it('creates nobody without a proven address', () => {
		expect(decideLogin(facts({ email: null }))).toEqual({
			action: 'refuse',
			reason: 'unverified'
		});
	});
});

describe('decideLogin, started while signed in', () => {
	it('connects the accounts, also without a proven address', () => {
		const expected = { action: 'connect', userId: 3 };
		expect(decideLogin(facts({ signedInUserId: 3 }))).toEqual(expected);
		expect(decideLogin(facts({ signedInUserId: 3, email: null }))).toEqual(expected);
		expect(decideLogin(facts({ signedInUserId: 3, emailTaken: true }))).toEqual(expected);
	});

	it('changes nothing if they are connected already', () => {
		expect(decideLogin(facts({ signedInUserId: 3, connectedUserId: 3 }))).toEqual({
			action: 'keep'
		});
	});

	it('does not switch to or take the account of another user', () => {
		expect(decideLogin(facts({ signedInUserId: 3, connectedUserId: 7 }))).toEqual({
			action: 'refuse',
			reason: 'taken'
		});
	});

	it('does not replace another Rizinos account', () => {
		expect(decideLogin(facts({ signedInUserId: 3, hasOtherAccount: true }))).toEqual({
			action: 'refuse',
			reason: 'other'
		});
	});
});

describe('provenEmail', () => {
	it('uses the spelling of the users table', () => {
		expect(provenEmail({ email: ' Ada@Example.com ', email_verified: true })).toBe(
			'ada@example.com'
		);
	});

	it('ignores an address that is unproven or missing', () => {
		expect(provenEmail({ email: 'ada@example.com', email_verified: false })).toBeNull();
		expect(provenEmail({ email: 'ada@example.com' })).toBeNull();
		expect(provenEmail({ email_verified: true })).toBeNull();
	});
});

describe('rizinosMessage', () => {
	it('knows its keys and nothing else', () => {
		expect(rizinosMessage('connected')?.ok).toBe(true);
		expect(rizinosMessage('denied')?.ok).toBe(false);
		expect(rizinosMessage(null)).toBeNull();
		expect(rizinosMessage('<b>hi</b>')).toBeNull();
		expect(rizinosMessage('constructor')).toBeNull();
	});
});
