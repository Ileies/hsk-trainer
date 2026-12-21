import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { db } from '#lib/server/db/index.js';
import { userWordState } from '#lib/server/db/schema.js';
import { generateText } from '#lib/server/openai.js';
import { createLogger } from '#lib/server/logger.js';

const log = createLogger('api.check-answer');

function levenshtein(a: string, b: string): number {
	const m = a.length,
		n = b.length;
	const dp = Array.from({ length: m + 1 }, (_, i) =>
		Array.from({ length: n + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0))
	);

	for (let i = 1; i <= m; i++)
		for (let j = 1; j <= n; j++)
			dp[i][j] =
				a[i - 1] === b[j - 1]
					? dp[i - 1][j - 1]
					: 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
	return dp[m][n];
}

export const POST: RequestHandler = async ({ request, locals }) => {
	if (!locals.user) error(401, 'Unauthorized');
	const userId = locals.user.id;

	const { wordId, hanzi, pinyinPlain, english, userAnswer } = await request.json();

	const correct = (pinyinPlain as string).replace(/\s/g, '').toLowerCase();
	const typed = ((userAnswer as string) ?? '').replace(/\s/g, '').toLowerCase();

	if (!typed) return Response.json({ valid: 1, reason: null });

	const dist = levenshtein(correct, typed);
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

	if (dist === 1 && maxLen >= 5) return accept('heuristic');
	if (dist <= 2 && maxLen >= 8) return accept('heuristic');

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
