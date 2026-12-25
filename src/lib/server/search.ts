import { like, or, sql, type SQL } from 'drizzle-orm';
import { vocabulary } from '#lib/server/db/schema.js';
import { stripTones } from '#lib/pinyin.js';

/** Remove what separates syllables, so that `nǐhǎo`, `nǐ hǎo` and `nǚ'ér` can be compared. */
const compact = (s: string) => s.replace(/[\s'’]/g, '');

/**
 * Condition and order for a search in hanzi, English and pinyin. Tones in the query never exclude a
 * word, they only decide the order: the identical word, the same spelling with other tones, words
 * that contain the query with its tones, all others.
 */
export function vocabularySearch(query: string): { where: SQL | undefined; orderBy: SQL[] } {
	const q = query.trim().normalize('NFC').toLowerCase();
	const toned = compact(q);
	const plain = stripTones(toned);

	const wordToned = sql`replace(lower(${vocabulary.pinyin}), ' ', '')`;
	const wordPlain = sql`replace(${vocabulary.pinyinPlain}, ' ', '')`;

	const where = or(
		like(vocabulary.hanzi, `%${q}%`),
		like(vocabulary.english, `%${q}%`),
		// An empty pattern would match every word
		plain ? sql`${wordPlain} like ${`%${plain}%`}` : undefined
	);

	const orderBy = [sql`${vocabulary.hskLevel}`];
	if (toned !== plain) {
		orderBy.unshift(sql`case
			when ${wordToned} = ${toned} then 0
			when ${wordPlain} = ${plain} then 1
			when ${wordToned} like ${`%${toned}%`} then 2
			else 3
		end`);
	}

	return { where, orderBy };
}
