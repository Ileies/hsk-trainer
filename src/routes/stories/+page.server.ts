import type { PageServerLoad } from './$types';
import { listStoriesFor } from '#lib/server/stories/index.js';

export const load: PageServerLoad = ({ locals }) => listStoriesFor(locals.user!.id);
