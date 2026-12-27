import type { PageServerLoad, Actions } from './$types';
import { db } from '#lib/server/db/index.js';
import { vocabulary, userWordState } from '#lib/server/db/schema.js';
import { eq, and, sql } from 'drizzle-orm';

export const load: PageServerLoad = async ({ url, locals }) => {
	const userId = locals.user!.id;
	const level = Number(url.searchParams.get('hsk'));
	const showAll = url.searchParams.get('all') === '1';
	// Every word of the vocabulary only one level at a time
	const hskLevel = level >= 1 && level <= 6 ? level : showAll ? 1 : null;

	const words = await db
		.select({
			id: vocabulary.id,
			hanzi: vocabulary.hanzi,
			pinyin: vocabulary.pinyin,
			english: vocabulary.english,
			hskLevel: vocabulary.hskLevel,
			learned: sql<number>`coalesce(${userWordState.learned}, 0)`
		})
		.from(vocabulary)
		.leftJoin(
			userWordState,
			and(eq(userWordState.vocabId, vocabulary.id), eq(userWordState.userId, userId))
		)
		.where(
			and(
				showAll ? undefined : eq(userWordState.learned, true),
				hskLevel ? eq(vocabulary.hskLevel, hskLevel) : undefined
			)
		)
		.orderBy(vocabulary.hskLevel, vocabulary.id);

	return { words, hskLevel, showAll };
};

export const actions: Actions = {
	unlearn: async ({ request, locals }) => {
		const userId = locals.user!.id;
		const data = await request.formData();
		const wordId = parseInt(data.get('wordId') as string);
		if (!wordId || isNaN(wordId)) return;
		await db
			.update(userWordState)
			.set({ learned: false, learnedAt: null })
			.where(and(eq(userWordState.userId, userId), eq(userWordState.vocabId, wordId)));
	}
};
