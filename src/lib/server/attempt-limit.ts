/** Limits how often something can be tried per key, for example guessing the PIN of an address. */
export type AttemptLimit = {
	/** Counts one attempt. False if there are none left: the caller must not even look at it. */
	take(key: string, now?: number): boolean;
	/** Forgets the attempts, after one that was right. */
	clear(key: string): void;
};

/**
 * `max` attempts per key, all of them back `windowMs` after the first one. Kept in memory, so a
 * restart forgets them. With more than `maxKeys` keys the oldest are dropped.
 */
export function createAttemptLimit(max: number, windowMs: number, maxKeys = 20_000): AttemptLimit {
	const windows = new Map<string, { used: number; ends: number }>();

	return {
		take(key, now = Date.now()) {
			const current = windows.get(key);
			if (current && current.ends > now) {
				if (current.used >= max) return false;
				current.used++;
				return true;
			}

			windows.delete(key);
			// The oldest come first, and all of them live equally long.
			for (const [old, { ends }] of windows) {
				if (ends > now && windows.size < maxKeys) break;
				windows.delete(old);
			}
			windows.set(key, { used: 1, ends: now + windowMs });
			return true;
		},
		clear(key) {
			windows.delete(key);
		}
	};
}
