import { describe, expect, it } from 'vitest';
import { decideLogin, normalizeEmail, rizinosMessage, type LoginFacts } from './rizinos-login';

const facts = (change: Partial<LoginFacts> = {}): LoginFacts => ({
	connectedUserId: null,
	signedInUserId: null,
	email: 'ada@example.com',
	emailUserId: null,
	hasOtherAccount: false,
	...change
});

describe('decideLogin, signed out', () => {
	it('signs in the connected user, whatever the address says', () => {
		const expected = { action: 'sign-in', userId: 7 };
		expect(decideLogin(facts({ connectedUserId: 7 }))).toEqual(expected);
		expect(decideLogin(facts({ connectedUserId: 7, emailUserId: 8 }))).toEqual(expected);
	});

	it('creates a user for a new address', () => {
		expect(decideLogin(facts())).toEqual({ action: 'create', email: 'ada@example.com' });
	});

	it('connects the existing user with the same address', () => {
		expect(decideLogin(facts({ emailUserId: 8 }))).toEqual({ action: 'connect', userId: 8 });
	});

	it('does not connect a user who has another RizinOS account', () => {
		expect(decideLogin(facts({ emailUserId: 8, hasOtherAccount: true }))).toEqual({
			action: 'refuse',
			reason: 'occupied'
		});
	});
});

describe('decideLogin, started while signed in', () => {
	it('connects the accounts, whatever the address says', () => {
		const expected = { action: 'connect', userId: 3 };
		expect(decideLogin(facts({ signedInUserId: 3 }))).toEqual(expected);
		expect(decideLogin(facts({ signedInUserId: 3, emailUserId: 8 }))).toEqual(expected);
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

	it('does not replace another RizinOS account', () => {
		expect(decideLogin(facts({ signedInUserId: 3, hasOtherAccount: true }))).toEqual({
			action: 'refuse',
			reason: 'other'
		});
	});
});

describe('normalizeEmail', () => {
	it('uses the spelling of the users table', () => {
		expect(normalizeEmail(' Ada@Example.com ')).toBe('ada@example.com');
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
