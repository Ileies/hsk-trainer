import type { PageServerLoad } from './$types';
import { getFinishedChapters, getWordStates, listStories } from '#lib/server/stories/index.js';
import { masteryOf } from '#lib/stories.js';

/** Below this share of known words, reading turns into looking things up. */
const COMFORTABLE = 0.85;

export const load: PageServerLoad = async ({ locals }) => {
	const userId = locals.user!.id;
	const [summaries, states, finished] = await Promise.all([
		listStories(),
		getWordStates(userId),
		getFinishedChapters(userId)
	]);

	const stories = summaries.map(({ words, ...story }) => {
		// Running words at each step
		const counts = { new: 0, pinyin: 0, hanzi: 0 };
		for (const { word, count } of words) counts[masteryOf(word, states)] += count;
		const known = counts.pinyin + counts.hanzi;
		const chaptersDone = (finished.get(story.id) ?? []).filter(
			(chapter) => chapter < story.chapterCount
		).length;
		return {
			...story,
			counts,
			known: known / (known + counts.new || 1),
			newWords: words.filter((w) => masteryOf(w.word, states) === 'new').length,
			chaptersDone,
			done: chaptersDone === story.chapterCount
		};
	});

	// Next up: a started story, else the one that teaches most while still being comfortable to read,
	// else the easiest one.
	const open = stories.filter((s) => !s.done);
	const byKnown = open.toSorted((a, b) => a.known - b.known);
	const recommended =
		open.find((s) => s.chaptersDone > 0) ??
		byKnown.find((s) => s.known >= COMFORTABLE) ??
		byKnown.at(-1);

	return { stories, recommendedId: recommended?.id ?? null };
};
