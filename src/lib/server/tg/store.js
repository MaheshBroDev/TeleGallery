import crypto from 'node:crypto';
import { db, nowIso } from '../db.js';

export function saveLogin({ provider, phone, step, state }) {
	const id = `lg_${crypto.randomBytes(9).toString('base64url')}`;
	const now = nowIso();
	const expires = new Date(Date.now() + 15 * 60 * 1000).toISOString();
	db.prepare(
		`INSERT INTO tg_logins (id, user_id, provider, phone, step, state, created_at, expires_at)
		 VALUES (?,?,?,?,?,?,?,?)`
	).run(id, null, provider, phone, step, JSON.stringify(state ?? {}), now, expires);
	return id;
}

export function getLogin(id) {
	const row = db.prepare('SELECT * FROM tg_logins WHERE id = ? AND expires_at > ?').get(id, nowIso());
	if (!row) return null;
	let state = {};
	try {
		state = JSON.parse(row.state || '{}');
	} catch {
		state = {};
	}
	return { id: row.id, provider: row.provider, phone: row.phone, step: row.step, state };
}

export function updateLogin(id, { step, state }) {
	db.prepare('UPDATE tg_logins SET step = ?, state = ? WHERE id = ?').run(step, JSON.stringify(state ?? {}), id);
}

export function clearLogin(id) {
	db.prepare('DELETE FROM tg_logins WHERE id = ?').run(id);
}

export function saveAccount(userId, { provider, sessionSealed, phone, profile }) {
	const now = nowIso();
	db.prepare(
		`INSERT INTO tg_accounts (user_id, provider, session_sealed, phone, tg_user_id, username, display_name, status, created_at, updated_at)
		 VALUES (?,?,?,?,?,?,?, 'ready', ?, ?)
		 ON CONFLICT(user_id) DO UPDATE SET
		   provider = excluded.provider,
		   session_sealed = excluded.session_sealed,
		   phone = excluded.phone,
		   tg_user_id = excluded.tg_user_id,
		   username = excluded.username,
		   display_name = excluded.display_name,
		   status = 'ready',
		   last_error = NULL,
		   updated_at = excluded.updated_at`
	).run(
		userId,
		provider,
		sessionSealed,
		phone ?? null,
		profile?.tgUserId ?? null,
		profile?.username ?? null,
		profile?.displayName ?? null,
		now,
		now
	);
}

export function getAccount(userId) {
	const row = db.prepare('SELECT * FROM tg_accounts WHERE user_id = ?').get(userId);
	if (!row) return null;
	return {
		provider: row.provider,
		sessionSealed: row.session_sealed,
		phone: row.phone,
		tgUserId: row.tg_user_id,
		username: row.username,
		displayName: row.display_name,
		status: row.status,
		lastError: row.last_error,
		fetchedAt: row.fetched_at,
		createdAt: row.created_at
	};
}

export function markAccount(userId, { status, lastError = null }) {
	db.prepare('UPDATE tg_accounts SET status = ?, last_error = ?, updated_at = ? WHERE user_id = ?').run(
		status,
		lastError,
		nowIso(),
		userId
	);
}

export function markFetched(userId) {
	const now = nowIso();
	db.prepare('UPDATE tg_accounts SET fetched_at = ?, updated_at = ? WHERE user_id = ?').run(now, now, userId);
}

export function replaceChats(userId, chats, { prune = false } = {}) {
	const now = nowIso();
	const insert = db.prepare(
		`INSERT INTO tg_chats (user_id, chat_id, title, kind, username, about, media_count, unavailable, unavailable_reason, last_message_at, fetched_at)
		 VALUES (?,?,?,?,?,?,?,?,?,?,?)
		 ON CONFLICT(user_id, chat_id) DO UPDATE SET
		   title = excluded.title,
		   kind = excluded.kind,
		   username = excluded.username,
		   about = excluded.about,
		   media_count = excluded.media_count,
		   unavailable = excluded.unavailable,
		   unavailable_reason = excluded.unavailable_reason,
		   last_message_at = excluded.last_message_at,
		   fetched_at = excluded.fetched_at`
	);
	const run = db.transaction((rows) => {
		for (const chat of rows) {
			insert.run(
				userId,
				String(chat.chatId),
				chat.title,
				chat.kind,
				chat.username ?? null,
				chat.about ?? null,
				Number(chat.mediaCount) || 0,
				chat.unavailable ? 1 : 0,
				chat.unavailableReason ?? null,
				chat.lastMessageAt ?? null,
				now
			);
		}
		if (!prune) return;
		const keep = new Set(rows.map((chat) => String(chat.chatId)));
		const existing = db.prepare('SELECT chat_id FROM tg_chats WHERE user_id = ?').all(userId);
		const delMedia = db.prepare('DELETE FROM tg_media WHERE user_id = ? AND chat_id = ?');
		const delChat = db.prepare('DELETE FROM tg_chats WHERE user_id = ? AND chat_id = ?');
		for (const row of existing) {
			if (keep.has(row.chat_id)) continue;
			delMedia.run(userId, row.chat_id);
			delChat.run(userId, row.chat_id);
		}
	});
	run(chats);
}

export function countChats(userId) {
	return db.prepare('SELECT COUNT(*) AS n FROM tg_chats WHERE user_id = ?').get(userId).n;
}

export function listChats(userId, { limit = null, availableOnly = false } = {}) {
	const where = ['c.user_id = ?'];
	const params = [userId];
	if (availableOnly) where.push('c.unavailable = 0');
	const capped = Number.isFinite(limit) && limit > 0;
	const rows = db
		.prepare(
			`SELECT c.*, (SELECT COUNT(*) FROM tg_media m WHERE m.user_id = c.user_id AND m.chat_id = c.chat_id) AS stored
			 FROM tg_chats c WHERE ${where.join(' AND ')}
			 ORDER BY c.unavailable ASC, COALESCE(c.last_message_at, '') DESC, c.title COLLATE NOCASE ASC${capped ? ' LIMIT ?' : ''}`
		)
		.all(...params, ...(capped ? [limit] : []));
	return rows.map((row) => ({
		chatId: row.chat_id,
		title: row.title,
		kind: row.kind,
		username: row.username,
		about: row.about,
		mediaCount: row.stored,
		unavailable: Boolean(row.unavailable),
		unavailableReason: row.unavailable_reason,
		lastMessageAt: row.last_message_at,
		fetchedAt: row.fetched_at
	}));
}

export function getChat(userId, chatId) {
	const row = db.prepare('SELECT * FROM tg_chats WHERE user_id = ? AND chat_id = ?').get(userId, String(chatId));
	if (!row) return null;
	return {
		chatId: row.chat_id,
		title: row.title,
		kind: row.kind,
		username: row.username,
		about: row.about,
		unavailable: Boolean(row.unavailable),
		unavailableReason: row.unavailable_reason,
		lastMessageAt: row.last_message_at
	};
}

export function upsertMedia(userId, chatId, items) {
	const insert = db.prepare(
		`INSERT INTO tg_media (user_id, chat_id, message_id, kind, name, mime, size, duration, width, height, posted_at, available, thumb)
		 VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)
		 ON CONFLICT(user_id, chat_id, message_id) DO UPDATE SET
		   kind = excluded.kind,
		   name = excluded.name,
		   mime = excluded.mime,
		   size = excluded.size,
		   duration = excluded.duration,
		   width = excluded.width,
		   height = excluded.height,
		   posted_at = excluded.posted_at,
		   available = excluded.available,
		   thumb = COALESCE(excluded.thumb, tg_media.thumb)`
	);
	const run = db.transaction((rows) => {
		for (const item of rows) {
			insert.run(
				userId,
				String(chatId),
				Number(item.messageId),
				item.kind,
				item.name ?? null,
				item.mime ?? null,
				Number(item.size) || 0,
				item.duration ?? null,
				item.width ?? null,
				item.height ?? null,
				item.postedAt,
				item.available === false ? 0 : 1,
				item.thumb ?? null
			);
		}
	});
	run(items);
}

function toMedia(row) {
	return {
		chatId: row.chat_id,
		messageId: row.message_id,
		kind: row.kind,
		name: row.name,
		mime: row.mime,
		size: row.size,
		duration: row.duration,
		width: row.width,
		height: row.height,
		postedAt: row.posted_at,
		available: Boolean(row.available),
		favorite: Boolean(row.favorite),
		important: Boolean(row.important),
		thumb: row.thumb
	};
}

export function getMedia(userId, chatId, messageId) {
	const row = db
		.prepare('SELECT * FROM tg_media WHERE user_id = ? AND chat_id = ? AND message_id = ?')
		.get(userId, String(chatId), Number(messageId));
	return row ? toMedia(row) : null;
}

export function setMediaFlags(userId, chatId, messageId, { favorite, important }) {
	const current = getMedia(userId, chatId, messageId);
	if (!current) return null;
	const nextFavorite = favorite === undefined ? current.favorite : Boolean(favorite);
	const nextImportant = important === undefined ? current.important : Boolean(important);
	db.prepare(
		'UPDATE tg_media SET favorite = ?, important = ? WHERE user_id = ? AND chat_id = ? AND message_id = ?'
	).run(nextFavorite ? 1 : 0, nextImportant ? 1 : 0, userId, String(chatId), Number(messageId));
	return getMedia(userId, chatId, messageId);
}

export function listSaved({ userId, filter = 'all', order = 'desc', cursor = null, limit = 24 }) {
	const where = ['m.user_id = ?', 'm.favorite = 1'];
	const params = [userId];
	if (filter && filter !== 'all') {
		where.push('m.kind = ?');
		params.push(filter);
	}
	if (cursor) {
		const [postedAt, messageId] = String(cursor).split('~');
		const cmp = order === 'asc' ? '>' : '<';
		where.push(`(m.posted_at ${cmp} ? OR (m.posted_at = ? AND m.message_id ${cmp} ?))`);
		params.push(postedAt, postedAt, Number(messageId));
	}
	const rows = db
		.prepare(
			`SELECT m.* FROM tg_media m WHERE ${where.join(' AND ')}
			 ORDER BY m.posted_at ${order === 'asc' ? 'ASC' : 'DESC'}, m.message_id ${order === 'asc' ? 'ASC' : 'DESC'}
			 LIMIT ?`
		)
		.all(...params, limit + 1);
	const hasMore = rows.length > limit;
	const items = rows.slice(0, limit).map(toMedia);
	return {
		items,
		nextCursor: hasMore && items.length ? `${items[items.length - 1].postedAt}~${items[items.length - 1].messageId}` : null,
		total: savedCount(userId, filter)
	};
}

export function listChatMedia(
	userId,
	chatId,
	{ filter = 'all', order = 'desc', limit = 24, cursor = null } = {}
) {
	const where = ['m.user_id = ?', 'm.chat_id = ?'];
	const params = [userId, String(chatId)];
	if (filter === 'archive') where.push("m.kind = 'archive'");
	else if (filter && filter !== 'all') {
		where.push('m.kind = ?');
		params.push(filter);
	}
	if (cursor) {
		where.push(`m.message_id ${order === 'asc' ? '>' : '<'} ?`);
		params.push(Number(cursor));
	}
	const rows = db
		.prepare(
			`SELECT m.* FROM tg_media m WHERE ${where.join(' AND ')}
			 ORDER BY m.message_id ${order === 'asc' ? 'ASC' : 'DESC'} LIMIT ?`
		)
		.all(...params, limit + 1);
	const more = rows.length > limit;
	const items = rows.slice(0, limit).map(toMedia);
	return {
		items,
		nextCursor: more && items.length ? String(items[items.length - 1].messageId) : null,
		total: null
	};
}

export function favoriteIds(userId, chatId, ids) {
	if (!ids.length) return new Set();
	const rows = db
		.prepare(
			`SELECT message_id FROM tg_media WHERE user_id = ? AND chat_id = ? AND favorite = 1 AND message_id IN (${ids
				.map(() => '?')
				.join(',')})`
		)
		.all(userId, String(chatId), ...ids);
	return new Set(rows.map((row) => row.message_id));
}

export function countsByKind(userId, chatId) {
	const rows = db
		.prepare('SELECT kind, COUNT(*) AS n FROM tg_media WHERE user_id = ? AND chat_id = ? GROUP BY kind')
		.all(userId, String(chatId));
	const out = { all: 0, image: 0, video: 0, audio: 0, document: 0, archive: 0 };
	for (const row of rows) {
		out[row.kind] = row.n;
		out.all += row.n;
	}
	return out;
}

export function savedCount(userId, filter = 'all') {
	const query =
		filter && filter !== 'all'
			? db.prepare('SELECT COUNT(*) AS n FROM tg_media WHERE user_id = ? AND favorite = 1 AND kind = ?')
			: db.prepare('SELECT COUNT(*) AS n FROM tg_media WHERE user_id = ? AND favorite = 1');
	const row = filter && filter !== 'all' ? query.get(userId, filter) : query.get(userId);
	return row.n;
}
