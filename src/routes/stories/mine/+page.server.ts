import type { PageServerLoad } from './$types';
import { listOwnStories } from '#lib/server/stories/store.js';

export const load: PageServerLoad = ({ locals }) => ({ own: listOwnStories(locals.user!.id) });
