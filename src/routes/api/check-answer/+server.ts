import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { db } from '#lib/server/db/index.js';
import { userWordState } from '#lib/server/db/schema.js';
import { generateText } from '#lib/server/openai.js';
import { createLogger } from '#lib/server/logger.js';
import { editDistance, isObviousTypo } from '#lib/pinyin.js';

const log = createLogger('api.check-answer');

export const POST: RequestHandler = async ({ request, locals }) => {
	if (!locals.user) error(401, 'Unauthorized');
	const userId = locals.user.id;

	const { wordId, hanzi, pinyinPlain, english, userAnswer } = await request.json();

	const correct = (pinyinPlain as string).replace(/\s/g, '').toLowerCase();
	const typed = ((userAnswer as string) ?? '').replace(/\s/g, '').toLowerCase();

	if (!typed) return Response.json({ valid: 1, reason: null });

	const dist = editDistance(correct, typed);
	const maxLen = Math.max(correct.length, typed.length);
	const ratio = dist / maxLen;

	async function accept(via: 'heuristic' | 'ai') {
		log.info('answer accepted as typo', { wordId, via, dist, correct_len: correct.length });
		if (wordId) {
			await db
				.insert(userWordState)
				.values({ userId, vocabId: wordId, learned: true, learnedAt: new Date() })
				.onConflictDoUpdate({
					target: [userWordState.userId, userWordState.vocabId],
					set: { learned: true, learnedAt: new Date() }
				});
		}
		return Response.json({ valid: 0, reason: null });
	}

	if (isObviousTypo(typed, correct)) return accept('heuristic');

	if (ratio >= 0.5) {
		log.info('answer rejected without AI (too different)', { wordId, dist, ratio });
		return Response.json({ valid: 1, reason: null });
	}

	// reasoning 'none' matters: with the default effort the model can spend the whole
	// 32-token budget on reasoning and return no text at all.
	const text = await generateText('check-answer', {
		service_tier: 'flex',
		reasoning: { effort: 'none' },
		max_output_tokens: 32,
		input: `Pinyin typo check.

Word: ${hanzi} (${english})
Correct: ${correct}
Typed: ${typed}

Is this a typo (student clearly knows the word) or a genuine pinyin mistake?
Reply "0" if it's clearly a typo (student knows the word). Otherwise a short reason under 8 words. No prefix.`
	});

	const isTypo = text.startsWith('0');

	if (isTypo) return accept('ai');
	log.info('answer rejected by AI', { wordId, dist, ratio, reason: text });
	return Response.json({ valid: 1, reason: text });
};
