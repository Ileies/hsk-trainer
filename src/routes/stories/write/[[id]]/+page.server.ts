import type { PageServerLoad } from './$types';
import { isAdmin } from '#lib/server/admin.js';
import { getOpenAIKey } from '#lib/server/openai.js';
import { appLexicon } from '#lib/server/stories/index.js';
import { lastPenName, openStory } from '#lib/server/stories/store.js';

export const load: PageServerLoad = ({ params, url, locals }) => {
	const user = locals.user!;
	return {
		draft: params.id ? openStory(user, params.id) : null,
		penName: lastPenName(user.id),
		/** Where the admin came from */
		forLibrary: isAdmin(user) && url.searchParams.has('library'),
		lexicon: appLexicon,
		hasAI: getOpenAIKey() !== null
	};
};
