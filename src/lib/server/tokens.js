import crypto from 'node:crypto';
import { db, nowIso } from './db.js';

const PREFIX = 'tgd_';

const hashOf = (raw) => crypto.createHash('sha256').update(String(raw)).digest('hex');

function rowToUser(row) {
	if (!row) return null;
	return {
		id: row.id,
		tgId: row.tg_id,
		username: row.username,
		firstName: row.first_name,
		lastName: row.last_name,
		photoUrl: row.photo_url,
		language: row.language,
		isDemo: Boolean(row.is_demo),
		role: row.role || 'user',
		bannedAt: row.banned_at || null,
		banReason: row.ban_reason || null,
		createdAt: row.created_at
	};
}

export function createToken(userId, name = '') {
	const raw = `${PREFIX}${crypto.randomBytes(24).toString('hex')}`;
	const id = crypto.randomBytes(8).toString('hex');
	db.prepare(
		`INSERT INTO api_tokens (id, user_id, name, hash, prefix, created_at)
		 VALUES (?,?,?,?,?,?)`
	).run(id, userId, String(name || 'API token').slice(0, 80), hashOf(raw), raw.slice(0, 12), nowIso());
	return { id, token: raw, prefix: raw.slice(0, 12), name };
}

export function listTokens(userId) {
	return db
		.prepare(
			`SELECT id, name, prefix, created_at, last_used_at, revoked_at
			 FROM api_tokens WHERE user_id = ? ORDER BY created_at DESC`
		)
		.all(userId)
		.map((row) => ({
			id: row.id,
			name: row.name,
			prefix: row.prefix,
			createdAt: row.created_at,
			lastUsedAt: row.last_used_at,
			revokedAt: row.revoked_at
		}));
}

export function revokeToken(userId, id) {
	const result = db
		.prepare('UPDATE api_tokens SET revoked_at = ? WHERE id = ? AND user_id = ? AND revoked_at IS NULL')
		.run(nowIso(), String(id), userId);
	return result.changes > 0;
}

export function resolveToken(raw) {
	const value = String(raw || '').trim();
	if (!value.startsWith(PREFIX)) return null;
	const row = db
		.prepare(
			`SELECT t.id AS token_id, t.revoked_at, u.*
			 FROM api_tokens t JOIN users u ON u.id = t.user_id
			 WHERE t.hash = ?`
		)
		.get(hashOf(value));
	if (!row || row.revoked_at) return null;
	db.prepare('UPDATE api_tokens SET last_used_at = ? WHERE id = ?').run(nowIso(), row.token_id);
	return { user: rowToUser(row), tokenId: row.token_id };
}

export { PREFIX };
