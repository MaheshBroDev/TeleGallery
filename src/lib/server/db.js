import Database from 'better-sqlite3';
import path from 'node:path';
import fs from 'node:fs';
import { DATA_DIR } from './config.js';

fs.mkdirSync(DATA_DIR, { recursive: true });

export const db = new Database(path.join(DATA_DIR, 'telegallery.db'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.pragma('busy_timeout = 5000');
db.pragma('synchronous = NORMAL');
db.pragma('cache_size = -16000');
db.pragma('temp_store = MEMORY');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	tg_id TEXT UNIQUE,
	username TEXT,
	first_name TEXT,
	last_name TEXT,
	photo_url TEXT,
	language TEXT,
	is_demo INTEGER NOT NULL DEFAULT 0,
	created_at TEXT NOT NULL,
	last_login_at TEXT
);

CREATE TABLE IF NOT EXISTS sessions (
	id TEXT PRIMARY KEY,
	user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
	created_at TEXT NOT NULL,
	expires_at TEXT NOT NULL,
	user_agent TEXT,
	ip TEXT,
	last_seen_at TEXT
);

CREATE TABLE IF NOT EXISTS shares (
	id TEXT PRIMARY KEY,
	token TEXT NOT NULL UNIQUE,
	file_id TEXT NOT NULL REFERENCES files(id) ON DELETE CASCADE,
	user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
	created_at TEXT NOT NULL,
	expires_at TEXT,
	views INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_shares_file ON shares(file_id);

CREATE TABLE IF NOT EXISTS audit_log (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
	action TEXT NOT NULL,
	target_id TEXT,
	target_name TEXT,
	detail TEXT,
	ip TEXT,
	created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_audit_user ON audit_log(user_id, id);

-- chats the bot can read/copy from, discovered via getUpdates
CREATE TABLE IF NOT EXISTS chat_links (
	chat_id TEXT PRIMARY KEY,
	username TEXT,
	title TEXT,
	updated_at TEXT NOT NULL
);

-- a file may be a copy of a Telegram message that already holds the bytes
CREATE TABLE IF NOT EXISTS file_sources (
	file_id TEXT PRIMARY KEY REFERENCES files(id) ON DELETE CASCADE,
	origin_chat_id TEXT,
	origin_message_id INTEGER,
	source_url TEXT,
	telegram_link TEXT,
	imported_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS files (
	id TEXT PRIMARY KEY,
	user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
	parent_id TEXT,
	name TEXT NOT NULL,
	kind TEXT NOT NULL CHECK (kind IN ('file','folder')),
	size INTEGER NOT NULL DEFAULT 0,
	mime TEXT,
	storage TEXT NOT NULL DEFAULT 'local',
	deleted_at TEXT,
	starred INTEGER NOT NULL DEFAULT 0,
	created_at TEXT NOT NULL,
	updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS parts (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	file_id TEXT NOT NULL REFERENCES files(id) ON DELETE CASCADE,
	idx INTEGER NOT NULL,
	size INTEGER NOT NULL,
	tg_chat_id TEXT,
	tg_message_id INTEGER,
	tg_file_id TEXT,
	blob_path TEXT
);

CREATE INDEX IF NOT EXISTS idx_files_user_parent ON files(user_id, parent_id, deleted_at);
CREATE INDEX IF NOT EXISTS idx_files_deleted ON files(user_id, deleted_at);
CREATE INDEX IF NOT EXISTS idx_parts_file ON parts(file_id, idx);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
`);

// Additive migrations: older databases won't have the session metadata columns.
for (const [table, column, type] of [
	['sessions', 'user_agent', 'TEXT'],
	['sessions', 'ip', 'TEXT'],
	['sessions', 'last_seen_at', 'TEXT'],
	['files', 'mime_hint', 'TEXT'],
	['files', 'upload_fingerprint', 'TEXT'],
	['users', 'role', "TEXT NOT NULL DEFAULT 'user'"],
	['users', 'banned_at', 'TEXT'],
	['users', 'ban_reason', 'TEXT'],
	['audit_log', 'subject_user_id', 'INTEGER']
]) {
	const columns = db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
	if (!columns.includes(column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
}

db.exec('CREATE INDEX IF NOT EXISTS idx_sessions_expiry ON sessions(expires_at);');

db.exec(`CREATE TABLE IF NOT EXISTS api_tokens (
	id TEXT PRIMARY KEY,
	user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
	name TEXT,
	hash TEXT NOT NULL UNIQUE,
	prefix TEXT NOT NULL,
	created_at TEXT NOT NULL,
	last_used_at TEXT,
	revoked_at TEXT
)`);
db.exec('CREATE INDEX IF NOT EXISTS idx_api_tokens_user ON api_tokens(user_id, created_at DESC);');

db.exec(`CREATE TABLE IF NOT EXISTS metrics_daily (
	day TEXT NOT NULL,
	name TEXT NOT NULL,
	count INTEGER NOT NULL DEFAULT 0,
	PRIMARY KEY (day, name)
)`);

export const nowIso = () => new Date().toISOString();

// Existing share links remain public after migration.
if (!db.prepare('PRAGMA table_info(shares)').all().some((c) => c.name === 'access_mode')) {
    db.exec("ALTER TABLE shares ADD COLUMN access_mode TEXT NOT NULL DEFAULT 'anyone'");
}
db.exec(`CREATE TABLE IF NOT EXISTS share_requests (
    share_id TEXT NOT NULL REFERENCES shares(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status TEXT NOT NULL CHECK(status IN ('pending','approved','denied')),
    created_at TEXT NOT NULL,
    PRIMARY KEY (share_id, user_id)
);`);
db.exec(`
CREATE TABLE IF NOT EXISTS tg_accounts (
	user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
	provider TEXT NOT NULL,
	session_sealed TEXT,
	phone TEXT,
	tg_user_id TEXT,
	username TEXT,
	display_name TEXT,
	status TEXT NOT NULL DEFAULT 'pending',
	last_error TEXT,
	fetched_at TEXT,
	created_at TEXT NOT NULL,
	updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tg_chats (
	user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
	chat_id TEXT NOT NULL,
	title TEXT NOT NULL,
	kind TEXT NOT NULL,
	username TEXT,
	about TEXT,
	media_count INTEGER NOT NULL DEFAULT 0,
	unavailable INTEGER NOT NULL DEFAULT 0,
	unavailable_reason TEXT,
	last_message_at TEXT,
	fetched_at TEXT NOT NULL,
	PRIMARY KEY (user_id, chat_id)
);

CREATE TABLE IF NOT EXISTS tg_media (
	user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
	chat_id TEXT NOT NULL,
	message_id INTEGER NOT NULL,
	kind TEXT NOT NULL,
	name TEXT,
	mime TEXT,
	size INTEGER NOT NULL DEFAULT 0,
	duration INTEGER,
	width INTEGER,
	height INTEGER,
	posted_at TEXT NOT NULL,
	available INTEGER NOT NULL DEFAULT 1,
	favorite INTEGER NOT NULL DEFAULT 0,
	important INTEGER NOT NULL DEFAULT 0,
	thumb TEXT,
	PRIMARY KEY (user_id, chat_id, message_id)
);
CREATE INDEX IF NOT EXISTS idx_tg_media_page ON tg_media(user_id, chat_id, posted_at DESC, message_id DESC);
CREATE INDEX IF NOT EXISTS idx_tg_media_kind ON tg_media(user_id, chat_id, kind, posted_at DESC);
CREATE INDEX IF NOT EXISTS idx_tg_media_saved ON tg_media(user_id, favorite, posted_at DESC);

CREATE TABLE IF NOT EXISTS tg_logins (
	id TEXT PRIMARY KEY,
	user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
	provider TEXT NOT NULL,
	phone TEXT NOT NULL,
	step TEXT NOT NULL,
	state TEXT,
	created_at TEXT NOT NULL,
	expires_at TEXT NOT NULL
);
`);

db.exec(`
CREATE TABLE IF NOT EXISTS import_jobs (
	id TEXT PRIMARY KEY,
	user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
	kind TEXT NOT NULL CHECK(kind IN ('telegram','url')),
	source TEXT NOT NULL,
	chat_id TEXT,
	parent_id TEXT,
	name TEXT,
	status TEXT NOT NULL CHECK(status IN ('queued','running','done','error')),
	file_id TEXT,
	duplicate INTEGER NOT NULL DEFAULT 0,
	error TEXT,
	size INTEGER NOT NULL DEFAULT 0,
	total_parts INTEGER NOT NULL DEFAULT 0,
	received_parts INTEGER NOT NULL DEFAULT 0,
	created_at TEXT NOT NULL,
	updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_import_jobs_user ON import_jobs(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_import_jobs_status ON import_jobs(status, updated_at);

CREATE TABLE IF NOT EXISTS dav_uploads (
	user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
	parent_key TEXT NOT NULL,
	parent_id TEXT,
	name TEXT NOT NULL,
	upload_id TEXT NOT NULL,
	total INTEGER NOT NULL,
	received INTEGER NOT NULL DEFAULT 0,
	temp_path TEXT NOT NULL,
	mime TEXT,
	updated_at TEXT NOT NULL,
	PRIMARY KEY (user_id, parent_key, name)
);
`);
