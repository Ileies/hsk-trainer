import { drizzle } from 'drizzle-orm/bun-sqlite';
import { Database } from 'bun:sqlite';
import { DATA_DIR } from '$app/env/private';
import { getDatabasePath } from '#lib/server/db/path.js';
import * as schema from '#lib/server/db/schema.js';
import { createLogger } from '#lib/server/logger.js';

const log = createLogger('db');

const dbPath = getDatabasePath(DATA_DIR);

let client: Database;
try {
	client = new Database(dbPath);
} catch (err) {
	log.error('could not open database', { path: dbPath, err });
	throw err;
}
log.info('database opened', { path: dbPath });

export const db = drizzle(client, {
	schema,
	// Query text only (never the params: they can contain PINs and tokens). Visible with LOG_LEVEL=debug.
	logger: { logQuery: (query) => log.debug('sql', { query }) }
});
