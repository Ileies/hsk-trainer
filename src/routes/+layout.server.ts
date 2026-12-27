import { db } from '#lib/server/db/index.js';
import { vocabulary } from '#lib/server/db/schema.js';
import { isAdmin } from '#lib/server/admin.js';
import type { LayoutServerLoad } from './$types';

// Do not read `url` here: the whole vocabulary would be sent again on every navigation.
export const load: LayoutServerLoad = async ({ locals }) => {
	if (!locals.user) return { words: [], user: null, isAdmin: false };

	const words = await db
		.select({
			id: vocabulary.id,
			hanzi: vocabulary.hanzi,
			pinyin: vocabulary.pinyin,
			english: vocabulary.english,
			hskLevel: vocabulary.hskLevel
		})
		.from(vocabulary);

	return { words, user: locals.user, isAdmin: isAdmin(locals.user) };
};
