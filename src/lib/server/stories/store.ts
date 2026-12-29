/** Saving stories that are written in the app. Who may do what is decided here. */
import { and, desc, eq } from 'drizzle-orm';
import { error } from '@sveltejs/kit';
import { isAdmin } from '#lib/server/admin.js';
import { db } from '#lib/server/db/index.js';
import { stories, userStoryProgress } from '#lib/server/db/schema.js';
import { createLogger } from '#lib/server/logger.js';
import { checkStory } from '#lib/stories/check.js';
import { plainChinese, plainEnglish } from '#lib/stories/edit.js';
import type { StoryFile } from '#lib/stories/format.js';
import { appLexicon, bundledStory, forgetStory, loadVocabIndex } from './index.js';
import { InvalidStory, readStory } from './validate.js';

const log = createLogger('stories.store');

type User = NonNullable<App.Locals['user']>;

const MAX_STORIES_PER_USER = 50;
const MAX_NAME_LENGTH = 40;

/** Everybody can edit their own stories. Those of the app belong to the admin. */
export function canEdit(
	user: User,
	story: { official: boolean; authorId: number | null }
): boolean {
	return isAdmin(user) || (!story.official && story.authorId === user.id);
}

const findRow = (id: string) => db.select().from(stories).where(eq(stories.id, id)).get();

/** What the writer needs to open a story */
export type StoryDraft = {
	id: string;
	content: StoryFile;
	authorName: string;
	official: boolean;
	isPublished: boolean;
	/** Null when it is not in the database yet. Sent back when saving. */
	updatedAt: number | null;
	/** Comes with the app, so there is an original to go back to */
	isBundled: boolean;
};

export function openStory(user: User, id: string): StoryDraft {
	const row = findRow(id);
	const file = bundledStory(id);
	if (!row && !file) error(404, 'Story not found');
	if (!canEdit(user, row ?? { official: true, authorId: null })) {
		error(403, 'Only the author can edit this story');
	}
	return {
		id,
		content: row?.content ?? file!,
		authorName: row?.authorName ?? '',
		official: row?.official ?? true,
		isPublished: !row || row.publishedAt !== null,
		updatedAt: row?.updatedAt.getTime() ?? null,
		isBundled: Boolean(file)
	};
}

/** The stories somebody has written, last changed first */
export function listOwnStories(userId: number) {
	return db
		.select()
		.from(stories)
		.where(eq(stories.authorId, userId))
		.orderBy(desc(stories.updatedAt))
		.all()
		.map(({ id, content, official, publishedAt, updatedAt }) => ({
			id,
			hanzi: plainChinese(content.title.zh),
			english: plainEnglish(content.title.en),
			hskLevel: content.hskLevel,
			official,
			isPublished: publishedAt !== null,
			updatedAt
		}));
}

/** The pen name somebody used last */
export function lastPenName(userId: number): string {
	const row = db
		.select({ name: stories.authorName })
		.from(stories)
		.where(eq(stories.authorId, userId))
		.orderBy(desc(stories.updatedAt))
		.get();
	return row?.name ?? '';
}

/** "Where Is Rice?" becomes "where-is-rice". Without letters there is nothing to use. */
function slug(title: string): string {
	return title
		.normalize('NFKD')
		.replace(/[\p{M}'’]/gu, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '')
		.slice(0, 60);
}

/**
 * The stories of the app get a name like the files have. All others get a random end, so that a file
 * that is added later cannot have the same one, nor a page like /stories/community.
 */
function newId(title: string, official: boolean): string {
	const name = slug(title) || 'story';
	const isFree = (id: string) => !findRow(id) && !bundledStory(id);
	if (official && name.includes('-') && isFree(name)) return name;
	let id;
	do id = `${name}-${crypto.randomUUID().slice(0, 6)}`;
	while (!isFree(id));
	return id;
}

function readContent(value: unknown): StoryFile {
	try {
		return readStory(value);
	} catch (err) {
		if (err instanceof InvalidStory) error(400, err.message);
		throw err;
	}
}

function readName(value: unknown): string {
	const name = typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
	if (name.length > MAX_NAME_LENGTH) error(400, `The pen name is too long`);
	// Everybody sees it
	if (name.includes('@')) error(400, 'Choose a pen name, not your email address');
	return name;
}

async function requireNoErrors(content: StoryFile): Promise<void> {
	const { problems } = checkStory(content, await loadVocabIndex(), appLexicon);
	const first = problems.find(({ level }) => level === 'error');
	if (first) error(400, `The story is not ready: ${first.text}`);
}

/** Saves a draft or publishes. For a published story the change is live at once. */
export async function saveStory(user: User, input: Record<string, unknown>) {
	const id = typeof input.id === 'string' ? input.id : null;
	const content = readContent(input.content);
	const authorName = readName(input.authorName);
	const publish = input.publish === true;

	const current = id === null ? null : openStory(user, id);
	const official = isAdmin(user) && (Boolean(current?.isBundled) || input.official === true);
	if (publish) {
		if (!official && !authorName) error(400, 'The pen name is missing');
		await requireNoErrors(content);
	}

	const now = new Date();
	const values = { authorName, official, content, updatedAt: now };
	const firstPublished = publish ? now : null;

	let savedId: string;
	if (current && current.updatedAt !== null) {
		savedId = current.id;
		const before = findRow(savedId);
		const saved = db
			.update(stories)
			.set({ ...values, publishedAt: publish ? (before?.publishedAt ?? now) : null })
			.where(
				and(eq(stories.id, savedId), eq(stories.updatedAt, new Date(Number(input.updatedAt) || 0)))
			)
			.returning({ id: stories.id })
			.all();
		if (saved.length === 0) {
			error(409, 'The story was changed somewhere else. Copy your text and reload the page.');
		}
	} else {
		const own = await db.$count(stories, eq(stories.authorId, user.id));
		if (!isAdmin(user) && own >= MAX_STORIES_PER_USER) {
			error(403, `You can have ${MAX_STORIES_PER_USER} stories. Delete one first.`);
		}
		savedId = current?.id ?? newId(plainEnglish(content.title.en), official);
		db.insert(stories)
			.values({ ...values, id: savedId, authorId: user.id, publishedAt: firstPublished })
			.run();
	}

	forgetStory(savedId);
	log.info('story saved', { storyId: savedId, published: publish, official });
	return { id: savedId, updatedAt: now.getTime(), isPublished: publish };
}

/** For a story that comes with the app, this brings the original back. */
export function deleteStory(user: User, id: string): void {
	const { isBundled } = openStory(user, id);
	db.transaction((tx) => {
		tx.delete(stories).where(eq(stories.id, id)).run();
		if (!isBundled) tx.delete(userStoryProgress).where(eq(userStoryProgress.storyId, id)).run();
	});
	forgetStory(id);
	log.warn('story deleted', { storyId: id, original_restored: isBundled });
}
