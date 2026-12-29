import type { RequestHandler } from './$types';
import { error } from '@sveltejs/kit';
import { createAttemptLimit } from '#lib/server/attempt-limit.js';
import { createLogger } from '#lib/server/logger.js';
import { generateText } from '#lib/server/openai.js';
import {
	ANNOTATION_SCHEMA,
	buildAnnotatePrompt,
	buildRetryPrompt,
	readAnnotation
} from '#lib/server/stories/annotate.js';
import { appLexicon, loadVocabIndex } from '#lib/server/stories/index.js';
import { InvalidStory, readWordList } from '#lib/server/stories/validate.js';
import { cleanChinese } from '#lib/stories/edit.js';
import { StoryMarkupError } from '#lib/stories/markup.js';

const log = createLogger('api.story-annotate');

const MAX_LENGTH = 300;
const MAX_TRIES = 3;
/** Sentences per user and hour, enough for the longest story */
const limit = createAttemptLimit(300, 60 * 60 * 1000);

/** Let the AI find the words of a sentence, their meanings, and the links to the translation. */
export const POST: RequestHandler = async ({ request, locals }) => {
	if (!locals.user) error(401, 'Unauthorized');

	const { zh, en, hskLevel, words, context } = await request.json();
	if (typeof zh !== 'string' || typeof en !== 'string' || !cleanChinese(zh)) {
		error(400, 'The Chinese is missing');
	}
	if (zh.length > MAX_LENGTH || en.length > MAX_LENGTH * 2) error(400, 'The sentence is too long');
	if (!Number.isInteger(hskLevel) || !Array.isArray(context)) error(400, 'Invalid payload');

	let own;
	try {
		own = readWordList(words);
	} catch (err) {
		if (err instanceof InvalidStory) error(400, err.message);
		throw err;
	}
	if (!limit.take(String(locals.user.id))) error(429, 'Too many sentences, try again in an hour');

	const input = {
		zh: cleanChinese(zh),
		en: en.replace(/[[\]|]/g, '').trim(),
		hskLevel,
		context: context.slice(-3).map((sentence) => String(sentence).slice(0, MAX_LENGTH)),
		vocab: await loadVocabIndex(),
		lexicon: { ...appLexicon, ...own }
	};

	let prompt = buildAnnotatePrompt(input);
	for (let attempt = 1; attempt <= MAX_TRIES; attempt++) {
		const reply = await generateText('story-annotate', {
			input: prompt,
			reasoning: { effort: 'low' },
			text: {
				format: { type: 'json_schema', name: 'sentence', strict: true, schema: ANNOTATION_SCHEMA }
			}
		});
		try {
			return Response.json(readAnnotation(reply, input));
		} catch (err) {
			if (!(err instanceof StoryMarkupError)) throw err;
			log.warn('AI reply cannot be used', { attempt, reason: err.message });
			prompt = buildRetryPrompt(input, reply, err.message);
		}
	}
	error(502, 'The AI found no good solution for this sentence');
};
