// One-time: adds the table for "Login with Rizinos" (user_identities), with a backup before it.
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
		.query("SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = 'user_identities'")
		.get();
	if (exists) {
		console.log('user_identities exists already, nothing to do.');
	} else {
		const backup = join(dirname(path), 'local-before-rizinos-login.db');
		if (existsSync(backup)) throw new Error(`${backup} exists already.`);
		db.query('VACUUM INTO ?').run(backup);
		chmodSync(backup, 0o600);
		console.log(`Backup: ${backup}`);

		db.transaction(() => {
			db.run(`CREATE TABLE user_identities (
				iss text NOT NULL,
				sub text NOT NULL,
				user_id integer NOT NULL,
				created_at integer NOT NULL,
				PRIMARY KEY(iss, sub)
			)`);
			db.run('CREATE UNIQUE INDEX user_identities_user_uniq ON user_identities (user_id, iss)');
		})();
		console.log('Created user_identities.');
	}
	console.log('Integrity:', db.query('PRAGMA integrity_check').get());
} finally {
	db.close();
}
