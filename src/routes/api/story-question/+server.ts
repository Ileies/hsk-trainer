import type { RequestHandler } from './$types';
import { error } from '@sveltejs/kit';
import { generateText } from '#lib/server/openai.js';
import { createLogger } from '#lib/server/logger.js';
import { getStory } from '#lib/server/stories/index.js';
import { chineseText } from '#lib/stories.js';

const log = createLogger('api.story-question');

const MAX_QUESTION_LENGTH = 500;

/** Answer a question about one sentence of a story, optionally about one word in it. */
export const POST: RequestHandler = async ({ request, locals }) => {
	if (!locals.user) error(401, 'Unauthorized');

	const { storyId, chapter, sentence, token, question } = await request.json();
	if (typeof question !== 'string' || !question.trim()) error(400, 'Missing question');
	if (question.length > MAX_QUESTION_LENGTH) error(400, 'Question is too long');

	const story = typeof storyId === 'string' ? await getStory(storyId) : null;
	const sentences = story?.chapters[chapter]?.paragraphs.flat();
	const current = sentences?.[sentence];
	if (!story || !sentences || !current) error(404, 'Sentence not found');

	const word = current.tokens[token];
	const context = sentences
		.slice(Math.max(0, sentence - 2), sentence + 2)
		.map((s) => `${chineseText(s.tokens)} (${s.english})`)
		.join('\n');

	const prompt = `You are helping a student of Mandarin Chinese who is reading a graded story at HSK level ${story.hskLevel}.

Story: "${story.title.english}" (${story.title.hanzi})

Passage:
${context}

The question is about this sentence: ${chineseText(current.tokens)}
Translation: ${current.english}
${word ? `In particular about the word: ${word.text} (${word.pinyin}), here meaning "${word.gloss}"\n` : ''}
Student question: ${question}

Answer in 2-5 short sentences, in Markdown. Assume the student knows HSK 1-${story.hskLevel} vocabulary. Focus on the "why" (usage, grammar, nuance), not on dictionary definitions. Write Chinese words as characters followed by pinyin with tone marks.`;

	log.info('story question', { storyId, chapter, sentence, about_word: Boolean(word) });

	return Response.json({ answer: await generateText('story-question', { input: prompt }) });
};
