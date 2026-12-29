import type { PageServerLoad } from './$types';
import { error } from '@sveltejs/kit';
import { getFinishedChapters, getStory, getWordStates } from '#lib/server/stories/index.js';
import { canEdit } from '#lib/server/stories/store.js';

export const load: PageServerLoad = async ({ params, url, locals }) => {
	const userId = locals.user!.id;
	const story = await getStory(params.id);
	if (!story) error(404, 'Story not found');

	const finished = (await getFinishedChapters(userId)).get(story.id) ?? [];
	const firstOpen = story.chapters.findIndex((_, i) => !finished.includes(i));

	// ?chapter=2 is 1-based for humans, everything else counts from 0
	const requested = Number(url.searchParams.get('chapter') ?? NaN) - 1;
	const current = requested in story.chapters ? requested : Math.max(firstOpen, 0);
	const chapter = story.chapters[current];

	const vocabIds = new Set(
		chapter.paragraphs.flat().flatMap((s) => s.tokens.flatMap((t) => t.vocabIds))
	);

	return {
		story: {
			id: story.id,
			title: story.title,
			hskLevel: story.hskLevel,
			description: story.description,
			official: story.official,
			authorName: story.authorName,
			canEdit: canEdit(locals.user!, story)
		},
		chapters: story.chapters.map(({ title }, i) => ({ title, done: finished.includes(i) })),
		current,
		chapter,
		vocab: Object.fromEntries([...story.vocab].filter(([id]) => vocabIds.has(id))),
		states: await getWordStates(userId, [...vocabIds])
	};
};
