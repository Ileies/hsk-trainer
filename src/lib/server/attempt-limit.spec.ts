import { describe, expect, it } from 'vitest';
import { createAttemptLimit } from './attempt-limit';

describe('createAttemptLimit', () => {
	it('allows the maximum and then nothing until the window ends', () => {
		const limit = createAttemptLimit(3, 1000);
		expect([0, 10, 20, 30].map((now) => limit.take('ada', now))).toEqual([true, true, true, false]);
		expect(limit.take('ada', 999)).toBe(false);
		expect(limit.take('ada', 1000)).toBe(true);
	});

	it('does not extend the window with refused attempts', () => {
		const limit = createAttemptLimit(1, 1000);
		limit.take('ada', 0);
		limit.take('ada', 900);
		expect(limit.take('ada', 1000)).toBe(true);
	});

	it('counts every key on its own', () => {
		const limit = createAttemptLimit(1, 1000);
		limit.take('ada', 0);
		expect(limit.take('ada', 1)).toBe(false);
		expect(limit.take('bob', 1)).toBe(true);
	});

	it('starts over after a right attempt', () => {
		const limit = createAttemptLimit(1, 1000);
		limit.take('ada', 0);
		limit.clear('ada');
		expect(limit.take('ada', 1)).toBe(true);
	});

	it('drops the oldest key when there are too many', () => {
		const limit = createAttemptLimit(1, 1000, 2);
		limit.take('ada', 0);
		limit.take('bob', 1);
		limit.take('eve', 2);
		expect(limit.take('bob', 3)).toBe(false);
		expect(limit.take('eve', 3)).toBe(false);
		expect(limit.take('ada', 3)).toBe(true);
	});
});
