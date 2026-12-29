import type { RequestHandler } from './$types';
import { error } from '@sveltejs/kit';
import { deleteStory, saveStory } from '#lib/server/stories/store.js';

async function readBody(request: Request): Promise<Record<string, unknown>> {
	const body = await request.json().catch(() => null);
	if (typeof body !== 'object' || body === null) error(400, 'Invalid payload');
	return body;
}

/** Save a story of the writer, as a draft or for everybody. */
export const POST: RequestHandler = async ({ request, locals }) => {
	if (!locals.user) error(401, 'Unauthorized');
	return Response.json(await saveStory(locals.user, await readBody(request)));
};

export const DELETE: RequestHandler = async ({ request, locals }) => {
	if (!locals.user) error(401, 'Unauthorized');
	const { id } = await readBody(request);
	if (typeof id !== 'string') error(400, 'Invalid payload');
	deleteStory(locals.user, id);
	return Response.json({ ok: true });
};
