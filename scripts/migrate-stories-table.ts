// One-time: adds the table for stories written in the app (stories), with a backup before it.
// Creates exactly what `bun run db:push` would. Running it again changes nothing.
import { Database } from 'bun:sqlite';
import { chmodSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { getDatabasePath } from '#lib/server/db/path.js';

const path = getDatabasePath();
const db = new Database(path, { readwrite: true, create: false });
db.run('PRAGMA busy_timeout = 5000');

try {
	const exists = db
		.query("SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = 'stories'")
		.get();
	if (exists) {
		console.log('stories exists already, nothing to do.');
	} else {
		const backup = join(dirname(path), 'local-before-story-writer.db');
		if (existsSync(backup)) throw new Error(`${backup} exists already.`);
		db.query('VACUUM INTO ?').run(backup);
		chmodSync(backup, 0o600);
		console.log(`Backup: ${backup}`);

		db.transaction(() => {
			db.run(`CREATE TABLE stories (
				id text PRIMARY KEY NOT NULL,
				author_id integer NOT NULL,
				author_name text NOT NULL,
				official integer NOT NULL,
				content text NOT NULL,
				published_at integer,
				updated_at integer NOT NULL
			)`);
			db.run('CREATE INDEX stories_author_idx ON stories (author_id)');
		})();
		console.log('Created stories.');
	}
	console.log('Integrity:', db.query('PRAGMA integrity_check').get());
} finally {
	db.close();
}
