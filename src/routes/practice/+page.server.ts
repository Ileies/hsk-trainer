import type { PageServerLoad, Actions } from './$types';
import { db } from '#lib/server/db/index.js';
import { vocabulary, userWordState } from '#lib/server/db/schema.js';
import { eq, and } from 'drizzle-orm';
import { fail } from '@sveltejs/kit';
import {
	getPracticeData,
	parseNullableInt,
	parsePositiveIds,
	recordAnswer,
	serializePracticeWord
} from '#lib/server/practice.js';
import { isCorrectPinyin } from '#lib/pinyin.js';
import { createLogger } from '#lib/server/logger.js';

const log = createLogger('practice');

export const load: PageServerLoad = async ({ url, locals }) => {
	const userId = locals.user!.id;
	const hsk = parseNullableInt(url.searchParams.get('hsk'));
	const excludeIds = parsePositiveIds(url.searchParams.get('exclude'));
	const lastId = parseNullableInt(url.searchParams.get('last'));
	const practiceData = await getPracticeData(userId, hsk, excludeIds, lastId);

	// `?hsk=all` leaves a level that is being practiced, no parameter goes on with it
	return { ...practiceData, hsk, allLevels: url.searchParams.get('hsk') === 'all' };
};

export const actions: Actions = {
	answer: async ({ request, locals }) => {
		const userId = locals.user!.id;
		const formData = await request.formData();
		const wordId = parseInt(formData.get('wordId') as string);
		const userAnswer = ((formData.get('answer') as string) ?? '').trim().toLowerCase();

		if (!wordId || isNaN(wordId)) {
			log.warn('answer rejected: invalid word id', { raw: String(formData.get('wordId')) });
			return fail(400, { error: 'Invalid word ID' });
		}

		const [word] = await db.select().from(vocabulary).where(eq(vocabulary.id, wordId));
		if (!word) {
			log.warn('answer rejected: word not found', { wordId });
			return fail(404, { error: 'Word not found' });
		}

		const correct = isCorrectPinyin(userAnswer, word.pinyinPlain);
		await recordAnswer(userId, wordId, correct);

		const [state] = await db
			.select()
			.from(userWordState)
			.where(and(eq(userWordState.userId, userId), eq(userWordState.vocabId, wordId)));

		log.info('answer checked', { wordId, correct, mistakes: state?.mistakeCount ?? 0 });
		// The typed text itself only at debug level
		log.debug('answer text', { wordId, typed: userAnswer, expected: word.pinyinPlain });

		const wordWithState = {
			...word,
			learned: state?.learned ? 1 : 0,
			learnedAt: state?.learnedAt ?? null,
			starred: state?.starred ? 1 : 0,
			mistakeCount: state?.mistakeCount ?? (correct ? 0 : 1),
			seenAt: state?.seenAt ?? null
		};

		return {
			correct,
			userAnswer,
			word: serializePracticeWord(wordWithState)
		};
	}
};
