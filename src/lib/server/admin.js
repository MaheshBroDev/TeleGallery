import { db, nowIso } from './db.js';
import { record } from './audit.js';
import { accountContext } from './tg/account.js';
import { matchesAdminId } from './config.js';
import { funnel as funnelStats } from './metrics.js';

const DAY = 24 * 60 * 60 * 1000;
const since = (ms) => new Date(Date.now() - ms).toISOString();

export function isAdmin(user) {
	if (!user) return false;
	if (user.role === 'admin') return true;
	return matchesAdminId(user.tgId);
}

export function syncRole(userId) {
	const row = db.prepare('SELECT tg_id FROM users WHERE id = ?').get(userId);
	if (row?.tg_id && matchesAdminId(row.tg_id)) {
		db.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(userId);
	}
}

export function displayName(row) {
	if (!row) return 'Unknown';
	const name = [row.first_name, row.last_name].filter(Boolean).join(' ');
	return name || row.username || `#${row.id}`;
}

export function overview() {
	const users = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
	const admins = db.prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'admin'").get().c;
	const banned = db.prepare('SELECT COUNT(*) AS c FROM users WHERE banned_at IS NOT NULL').get().c;
	const sessions = db.prepare('SELECT COUNT(*) AS c FROM sessions WHERE expires_at > ?').get(nowIso()).c;
	const files = db
		.prepare(
			`SELECT COUNT(*) AS count, COALESCE(SUM(size),0) AS bytes FROM files
			 WHERE deleted_at IS NULL AND kind = 'file' AND storage != 'pending'`
		)
		.get();
	const trash = db
		.prepare(
			`SELECT COUNT(*) AS count, COALESCE(SUM(size),0) AS bytes FROM files
			 WHERE deleted_at IS NOT NULL AND kind = 'file'`
		)
		.get();
	const chats = db.prepare('SELECT COUNT(*) AS c FROM tg_chats').get().c;
	const media = db.prepare('SELECT COUNT(*) AS c FROM tg_media').get().c;
	const accounts = db.prepare("SELECT COUNT(*) AS c FROM tg_accounts WHERE status = 'ready'").get().c;
	const logins = db.prepare('SELECT COUNT(*) AS c FROM audit_log WHERE action = ? AND created_at > ?').get('auth.login', since(DAY)).c;
	const uploads = db.prepare('SELECT COUNT(*) AS c FROM audit_log WHERE action = ? AND created_at > ?').get('upload', since(DAY)).c;
	const byAction = db
		.prepare(
			`SELECT action, COUNT(*) AS count FROM audit_log WHERE created_at > ? GROUP BY action ORDER BY count DESC LIMIT 12`
		)
		.all(since(DAY));
	const storage = db
		.prepare(
			`SELECT COALESCE(storage,'local') AS mode, COUNT(*) AS count, COALESCE(SUM(size),0) AS bytes
			 FROM files WHERE deleted_at IS NULL AND kind='file' GROUP BY mode`
		)
		.all();
	return {
		users,
		admins,
		banned,
		sessions,
		files: files.count,
		bytes: files.bytes,
		trashFiles: trash.count,
		trashBytes: trash.bytes,
		chats,
		media,
		accounts,
		logins24h: logins,
		uploads24h: uploads,
		byAction,
		storage,
		funnel: funnelStats(14)
	};
}

export function listUsers({ q = '', filter = 'all' } = {}) {
	const like = `%${String(q || '').trim()}%`;
	const where = [];
	if (q) where.push('(u.username LIKE :like OR u.first_name LIKE :like OR u.last_name LIKE :like OR u.tg_id LIKE :like)');
	if (filter === 'banned') where.push('u.banned_at IS NOT NULL');
	if (filter === 'admins') where.push("u.role = 'admin'");
	if (filter === 'connected') where.push('EXISTS (SELECT 1 FROM tg_accounts a WHERE a.user_id = u.id AND a.status = :ready)');
	const sql = `
		SELECT u.*,
			(SELECT COUNT(*) FROM sessions s WHERE s.user_id = u.id AND s.expires_at > :now) AS sessions,
			(SELECT COUNT(*) FROM files f WHERE f.user_id = u.id AND f.deleted_at IS NULL AND f.kind = 'file') AS files,
			(SELECT COALESCE(SUM(f.size),0) FROM files f WHERE f.user_id = u.id AND f.deleted_at IS NULL AND f.kind = 'file') AS bytes,
			(SELECT COUNT(*) FROM tg_chats c WHERE c.user_id = u.id) AS chats,
			(SELECT COUNT(*) FROM tg_media m WHERE m.user_id = u.id AND m.favorite = 1) AS saved,
			(SELECT a.status FROM tg_accounts a WHERE a.user_id = u.id) AS account
		FROM users u
		${where.length ? 'WHERE ' + where.join(' AND ') : ''}
		ORDER BY u.last_login_at DESC NULLS LAST, u.id DESC
		LIMIT 200`;
	const params = { now: nowIso(), like, ready: 'ready' };
	return db.prepare(sql).all(params).map((row) => ({
		id: row.id,
		tgId: row.tg_id,
		name: displayName(row),
		username: row.username,
		role: row.role || 'user',
		bannedAt: row.banned_at,
		banReason: row.ban_reason,
		isDemo: Boolean(row.is_demo),
		createdAt: row.created_at,
		lastLoginAt: row.last_login_at,
		sessions: row.sessions,
		files: row.files,
		bytes: row.bytes,
		chats: row.chats,
		saved: row.saved,
		account: row.account || null
	}));
}

export function setBan(actor, userId, { banned, reason = null }) {
	const target = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(userId));
	if (!target) return { error: 'That person does not exist.', status: 404 };
	if (target.id === actor.id && banned) return { error: 'You cannot suspend your own account.', status: 400 };
	if (banned) {
		db.prepare('UPDATE users SET banned_at = ?, ban_reason = ? WHERE id = ?').run(nowIso(), reason || null, target.id);
		db.prepare('DELETE FROM sessions WHERE user_id = ?').run(target.id);
	} else {
		db.prepare('UPDATE users SET banned_at = NULL, ban_reason = NULL WHERE id = ?').run(target.id);
	}
	record({
		userId: actor.id,
		action: banned ? 'admin.ban' : 'admin.unban',
		targetId: String(target.id),
		targetName: displayName(target),
		detail: reason || null,
		subjectUserId: target.id
	});
	return { ok: true, banned: Boolean(banned) };
}

export function listAudit({ action = '', subjectId = null, actorId = null, limit = 100, offset = 0 } = {}) {
	const where = [];
	if (action) where.push('a.action = :action');
	if (subjectId) where.push('a.subject_user_id = :subjectId');
	if (actorId) where.push('a.user_id = :actorId');
	const rows = db
		.prepare(
			`SELECT a.*, u.username AS actor_username, u.first_name AS actor_first, s.username AS subject_username, s.first_name AS subject_first
			 FROM audit_log a
			 LEFT JOIN users u ON u.id = a.user_id
			 LEFT JOIN users s ON s.id = a.subject_user_id
			 ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
			 ORDER BY a.id DESC LIMIT :limit OFFSET :offset`
		)
		.all({
			action: action || null,
			subjectId: subjectId ? Number(subjectId) : null,
			actorId: actorId ? Number(actorId) : null,
			limit: Math.min(Number(limit) || 100, 300),
			offset: Number(offset) || 0
		});
	return rows.map((row) => ({
		id: row.id,
		action: row.action,
		actor: displayName({ first_name: row.actor_first, username: row.actor_username, id: row.user_id }),
		subject: row.subject_user_id
			? displayName({ first_name: row.subject_first, username: row.subject_username, id: row.subject_user_id })
			: null,
		subjectUserId: row.subject_user_id,
		targetId: row.target_id,
		targetName: row.target_name,
		detail: row.detail,
		ip: row.ip,
		createdAt: row.created_at
	}));
}

export function actions() {
	return db.prepare('SELECT action, COUNT(*) AS count FROM audit_log GROUP BY action ORDER BY count DESC').all();
}

export function reviewable() {
	return db
		.prepare(
			`SELECT u.*, a.status AS account, a.display_name, a.phone,
				(SELECT COUNT(*) FROM tg_chats c WHERE c.user_id = u.id) AS chats,
				(SELECT COUNT(*) FROM tg_media m WHERE m.user_id = u.id) AS media
			 FROM users u JOIN tg_accounts a ON a.user_id = u.id
			 ORDER BY media DESC, u.last_login_at DESC`
		)
		.all()
		.map((row) => ({
			id: row.id,
			name: row.display_name || displayName(row),
			tgId: row.tg_id,
			phone: row.phone,
			account: row.account,
			bannedAt: row.banned_at,
			chats: row.chats,
			media: row.media
		}));
}

export function reviewChats(userId) {
	return db
		.prepare(
			`SELECT c.chat_id AS chatId, c.title, c.kind, c.unavailable,
				(SELECT COUNT(*) FROM tg_media m WHERE m.user_id = c.user_id AND m.chat_id = c.chat_id) AS media
			 FROM tg_chats c WHERE c.user_id = ? ORDER BY media DESC, c.title`
		)
		.all(Number(userId));
}

/** Private content: a written reason is required and every read is written to the audit log. */
export async function reviewMedia(actor, userId, { chatId, filter = 'all', reason, ip = null }) {
	if (!reason || String(reason).trim().length < 4) {
		return { error: 'A written reason is required before opening someone else’s files.', status: 400 };
	}
	const { session, provider } = await accountContext(Number(userId));
	const page = await provider.listMedia({ session, chatId, filter, order: 'desc', limit: 24 });
	record({
		userId: actor.id,
		action: 'admin.content.view',
		targetId: String(chatId),
		targetName: `media of user ${userId}`,
		detail: JSON.stringify({ reason, filter, items: page.items.length }),
		ip,
		subjectUserId: Number(userId)
	});
	return { ok: true, items: page.items, nextCursor: page.nextCursor };
}

export async function reviewFile(actor, userId, { chatId, messageId, reason, ip = null }) {
	if (!reason || String(reason).trim().length < 4) {
		return { error: 'A written reason is required before opening someone else’s files.', status: 400 };
	}
	const { session, provider } = await accountContext(Number(userId));
	const file = await provider.download({ session, chatId, messageId: Number(messageId) });
	record({
		userId: actor.id,
		action: 'admin.content.open',
		targetId: String(messageId),
		targetName: `file of user ${userId}`,
		detail: JSON.stringify({ reason, chatId }),
		ip,
		subjectUserId: Number(userId)
	});
	return { ok: true, file };
}

export { DAY };
