import type { PageServerLoad } from './$types';
import { getDashboard } from '#lib/server/dashboard.js';
import { getLandingData } from '#lib/server/landing.js';
import { rizinosEnabled } from '#lib/server/rizinos.js';

/** The only page for everybody: visitors learn about the app, users see their progress. */
export const load: PageServerLoad = async ({ locals }) =>
	locals.user
		? { dashboard: await getDashboard(locals.user.id), landing: null }
		: { dashboard: null, landing: { ...(await getLandingData()), rizinos: rizinosEnabled } };
