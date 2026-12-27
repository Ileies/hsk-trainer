import type { PageServerLoad } from './$types';
import { getDashboard } from '#lib/server/dashboard.js';

export const load: PageServerLoad = async ({ locals }) => ({
	dashboard: await getDashboard(locals.user!.id)
});
