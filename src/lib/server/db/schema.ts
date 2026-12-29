import {
	integer,
	sqliteTable,
	text,
	index,
	primaryKey,
	uniqueIndex
} from 'drizzle-orm/sqlite-core';
import type { StoryFile } from '#lib/stories/format.js';

export const users = sqliteTable('users', {
	id: integer('id').primaryKey({ autoIncrement: true }),
	email: text('email').notNull().unique(),
	createdAt: integer('created_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date())
});

export const authTokens = sqliteTable('auth_tokens', {
	id: integer('id').primaryKey({ autoIncrement: true }),
	userId: integer('user_id').notNull(),
	token: text('token').notNull().unique(),
	pin: text('pin'),
	expiresAt: integer('expires_at', { mode: 'timestamp' }).notNull(),
	used: integer('used', { mode: 'boolean' }).notNull().default(false)
});

export const sessions = sqliteTable(
	'sessions',
	{
		id: text('id').primaryKey(),
		userId: integer('user_id').notNull(),
		expiresAt: integer('expires_at', { mode: 'timestamp' }).notNull()
	},
	(t) => ({
		userIdx: index('sessions_user_idx').on(t.userId)
	})
);

/** Accounts of another provider (RizinOS) that can sign in as a user. */
export const userIdentities = sqliteTable(
	'user_identities',
	{
		/** Issuer of the provider, https://api.rizinos.com */
		iss: text('iss').notNull(),
		/** The person's id at the provider. Unlike the email address it never changes hands. */
		sub: text('sub').notNull(),
		userId: integer('user_id').notNull(),
		createdAt: integer('created_at', { mode: 'timestamp' })
			.notNull()
			.$defaultFn(() => new Date())
	},
	(t) => ({
		pk: primaryKey({ columns: [t.iss, t.sub] }),
		userUniq: uniqueIndex('user_identities_user_uniq').on(t.userId, t.iss)
	})
);

export const explains = sqliteTable(
	'explains',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		vocabularyId: integer('vocabulary_id').notNull(),
		hanzi: text('hanzi').notNull(),
		pinyin: text('pinyin').notNull(),
		english: text('english').notNull(),
		userAnswer: text('user_answer').notNull(),
		explanation: text('explanation').notNull(),
		createdAt: integer('created_at', { mode: 'timestamp' })
			.notNull()
			.$defaultFn(() => new Date())
	},
	(table) => ({
		vocabIdx: index('explains_vocab_idx').on(table.vocabularyId),
		vocabAnswerUniq: uniqueIndex('explains_vocab_answer_uniq').on(
			table.vocabularyId,
			table.userAnswer
		)
	})
);

export const explainsUsers = sqliteTable(
	'explains_users',
	{
		explainId: integer('explain_id').notNull(),
		userId: integer('user_id').notNull()
	},
	(t) => ({
		pk: primaryKey({ columns: [t.explainId, t.userId] })
	})
);

export const explainsCache = sqliteTable('explains_cache', {
	vocabId: integer('vocab_id').primaryKey(),
	explanation: text('explanation').notNull(),
	createdAt: integer('created_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date())
});

export const vocabulary = sqliteTable(
	'vocabulary',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		hanzi: text('hanzi').notNull(),
		pinyin: text('pinyin').notNull(),
		pinyinPlain: text('pinyin_plain').notNull(),
		english: text('english').notNull(),
		hskLevel: integer('hsk_level').notNull(),
		exampleSentences: text('example_sentences')
	},
	(table) => ({
		hskIdx: index('hsk_level_idx').on(table.hskLevel)
	})
);

export const userWordState = sqliteTable(
	'user_word_state',
	{
		userId: integer('user_id').notNull(),
		vocabId: integer('vocab_id').notNull(),
		learned: integer('learned', { mode: 'boolean' }).notNull().default(false),
		learnedAt: integer('learned_at', { mode: 'timestamp' }),
		starred: integer('starred', { mode: 'boolean' }).notNull().default(false),
		mistakeCount: integer('mistake_count').notNull().default(0),
		seenAt: integer('seen_at', { mode: 'timestamp' }),
		hanziLearned: integer('hanzi_learned', { mode: 'boolean' }).notNull().default(false),
		hanziLearnedAt: integer('hanzi_learned_at', { mode: 'timestamp' })
	},
	(t) => ({
		pk: primaryKey({ columns: [t.userId, t.vocabId] }),
		learnedIdx: index('uws_learned_idx').on(t.userId, t.learned),
		starredIdx: index('uws_starred_idx').on(t.userId, t.starred)
	})
);

/** Story words outside the vocabulary: names, 哪儿, 说. They do not count towards the HSK progress. */
export const userStoryWord = sqliteTable(
	'user_story_word',
	{
		userId: integer('user_id').notNull(),
		/** `wordKey` from stories.ts: characters and pinyin, "哪儿 nǎr" */
		word: text('word').notNull(),
		learned: integer('learned', { mode: 'boolean' }).notNull(),
		hanziLearned: integer('hanzi_learned', { mode: 'boolean' }).notNull()
	},
	(t) => ({
		pk: primaryKey({ columns: [t.userId, t.word] })
	})
);

/**
 * Stories written in the app. The others are files in src/lib/server/stories/content. A row with the
 * id of such a file is a changed version of it and takes its place once it is published.
 */
export const stories = sqliteTable(
	'stories',
	{
		/** Part of the URL, never changes */
		id: text('id').primaryKey(),
		authorId: integer('author_id').notNull(),
		/** The pen name shown to readers, who must never see the email address */
		authorName: text('author_name').notNull(),
		/** Belongs to the stories of the app instead of the community. Only the admin decides that. */
		official: integer('official', { mode: 'boolean' }).notNull(),
		content: text('content', { mode: 'json' }).$type<StoryFile>().notNull(),
		/** Null for a draft, which only its author sees */
		publishedAt: integer('published_at', { mode: 'timestamp' }),
		/** Also tells whether somebody else has saved in the meantime */
		updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull()
	},
	(t) => ({
		authorIdx: index('stories_author_idx').on(t.authorId)
	})
);

export const userStoryProgress = sqliteTable(
	'user_story_progress',
	{
		userId: integer('user_id').notNull(),
		/** File name of the story without .json, or its id in `stories` */
		storyId: text('story_id').notNull(),
		/** 0-based index of a finished chapter */
		chapter: integer('chapter').notNull(),
		completedAt: integer('completed_at', { mode: 'timestamp' })
			.notNull()
			.$defaultFn(() => new Date())
	},
	(t) => ({
		pk: primaryKey({ columns: [t.userId, t.storyId, t.chapter] })
	})
);
