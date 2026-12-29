import type { PageServerLoad } from './$types';
import { listStoriesFor } from '#lib/server/stories/index.js';

export const load: PageServerLoad = async ({ locals }) => {
	const { stories } = await listStoriesFor(locals.user!.id, 'community');
	return { stories };
};
