import crypto from 'node:crypto';
import { db, nowIso } from './db.js';
import { matchesAdminId } from './config.js';
import { SESSION_DAYS } from './config.js';

export const SESSION_COOKIE = 'tg_session';
export const MAX_AGE = SESSION_DAYS * 24 * 60 * 60;

export function createSession(userId, { userAgent = null, ip = null } = {}) {
	const id = crypto.randomBytes(32).toString('hex');
	const expires = new Date(Date.now() + MAX_AGE * 1000);
	db.prepare(
		`INSERT INTO sessions (id, user_id, created_at, expires_at, user_agent, ip, last_seen_at)
		 VALUES (?,?,?,?,?,?,?)`
	).run(id, userId, nowIso(), expires.toISOString(), userAgent, ip, nowIso());
	db.prepare('UPDATE users SET last_login_at = ? WHERE id = ?').run(nowIso(), userId);
	return { id, expires };
}

export function getSessionUser(sessionId) {
	if (!sessionId) return null;
	try {
		const row = db
			.prepare(
				`SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
				 WHERE s.id = ? AND s.expires_at > ?`
			)
			.get(sessionId, nowIso());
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
	} catch {
		return null;
	}
}

/** Describe a user agent in the few words a person would use for their own device. */
export function banState(userId) {
	const row = db.prepare('SELECT banned_at, ban_reason FROM users WHERE id = ?').get(userId);
	return row?.banned_at ? { banned: true, reason: row.ban_reason } : { banned: false, reason: null };
}

export function describeDevice(userAgent = '') {
	const ua = userAgent || '';
	const browser = /Edg\//.test(ua)
		? 'Edge'
		: /OPR\//.test(ua)
			? 'Opera'
			: /Firefox\//.test(ua)
				? 'Firefox'
				: /Chrome\//.test(ua)
					? 'Chrome'
					: /Safari\//.test(ua)
						? 'Safari'
						: 'Browser';
	const platform = /iPhone/.test(ua)
		? 'iPhone'
		: /iPad/.test(ua)
			? 'iPad'
			: /Android/.test(ua)
				? 'Android'
				: /Macintosh|Mac OS X/.test(ua)
					? 'macOS'
					: /Windows/.test(ua)
						? 'Windows'
						: /Linux/.test(ua)
							? 'Linux'
							: 'Unknown device';
	return `${platform} · ${browser}`;
}

/** Every live session for a user, most recent first, with the current one flagged. */
export function listSessions(userId, currentId) {
	pruneExpired();
	return db
		.prepare('SELECT * FROM sessions WHERE user_id = ? AND expires_at > ? ORDER BY last_seen_at DESC, created_at DESC')
		.all(userId, nowIso())
		.map((row) => ({
			id: row.id,
			device: describeDevice(row.user_agent),
			ip: row.ip,
			createdAt: row.created_at,
			lastSeenAt: row.last_seen_at || row.created_at,
			expiresAt: row.expires_at,
			current: row.id === currentId
		}));
}

/** Revoke one session, scoped to its owner so ids from other users are inert. */
export function revokeSession(userId, sessionId) {
	const info = db.prepare('DELETE FROM sessions WHERE id = ? AND user_id = ?').run(sessionId, userId);
	return info.changes > 0;
}

/** Sign out every other device, keeping the caller signed in. */
export function revokeOthers(userId, keepId) {
	const info = db.prepare('DELETE FROM sessions WHERE user_id = ? AND id != ?').run(userId, keepId ?? '');
	return info.changes;
}

export function touchSession(sessionId) {
	if (!sessionId) return;
	db.prepare('UPDATE sessions SET last_seen_at = ? WHERE id = ?').run(nowIso(), sessionId);
}

export function pruneExpired() {
	db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(nowIso());
}

export function deleteSession(sessionId) {
	if (!sessionId) return;
	db.prepare('DELETE FROM sessions WHERE id = ?').run(sessionId);
}

export function profileName(user) {
	if (!user) return 'Guest';
	return [user.firstName, user.lastName].filter(Boolean).join(' ') || user.username || 'Telegram user';
}

export function initials(user) {
	if (!user) return 'TG';
	const s = profileName(user)
		.replace(/[^\p{L}\p{N} ]/gu, '')
		.trim();
	if (!s) return 'TG';
	const parts = s.split(/\s+/);
	return (parts[0][0] + (parts[1]?.[0] || '')).toUpperCase();
}

/** Upsert a telegram (or demo) account and return the internal user row id. */
export function upsertUser({ tgId, username, firstName, lastName, photoUrl, language, isDemo = false }) {
	const role = tgId && matchesAdminId(tgId) ? 'admin' : null;
	const existing = tgId ? db.prepare('SELECT * FROM users WHERE tg_id = ?').get(String(tgId)) : null;
	if (existing) {
		db.prepare(
			`UPDATE users SET username=?, first_name=?, last_name=?, photo_url=COALESCE(?, photo_url),
			 language=COALESCE(?, language), last_login_at=?, role=COALESCE(?, role) WHERE id=?`
		).run(
			username ?? null,
			firstName ?? null,
			lastName ?? null,
			photoUrl ?? null,
			language ?? null,
			nowIso(),
			role,
			existing.id
		);
		return existing.id;
	}
	const info = db
		.prepare(
			`INSERT INTO users (tg_id, username, first_name, last_name, photo_url, language, is_demo, created_at, last_login_at, role)
			 VALUES (?,?,?,?,?,?,?,?,?,?)`
		)
		.run(
			tgId ?? null,
			username ?? null,
			firstName ?? null,
			lastName ?? null,
			photoUrl ?? null,
			language ?? null,
			isDemo ? 1 : 0,
			nowIso(),
			nowIso(),
			role || 'user'
		);
	return Number(info.lastInsertRowid);
}

export { crypto };

const ACCOUNTS_COOKIE = 'tg_accounts';
function savedIds(event) {
	try { const ids = JSON.parse(event.cookies.get(ACCOUNTS_COOKIE) || '[]'); return Array.isArray(ids) ? ids.filter((id) => typeof id === 'string' && /^[a-f0-9]{64}$/.test(id)).slice(0, 10) : []; } catch { return []; }
}
function saveIds(event, ids) {
	event.cookies.set(ACCOUNTS_COOKIE, JSON.stringify(ids.slice(0, 10)), { path: '/', httpOnly: true, sameSite: 'lax', secure: event.url.protocol === 'https:', maxAge: MAX_AGE });
}
export function rememberAccount(event, id) {
	const old = event.cookies.get(SESSION_COOKIE);
	const ids = [id, old, ...savedIds(event)].filter(Boolean);
	const seen = new Set();
	saveIds(event, ids.filter((sid) => { const user = getSessionUser(sid); if (!user || seen.has(user.id)) return false; seen.add(user.id); return true; }));
}
export function browserAccounts(event) {
	const current = event.cookies.get(SESSION_COOKIE);
	return [...new Set([current, ...savedIds(event)].filter(Boolean))].map((id) => ({ id, user: getSessionUser(id) })).filter((a) => a.user);
}
export function forgetAccount(event, id) { saveIds(event, savedIds(event).filter((sid) => sid !== id)); }
