import { json } from '#lib/server/http.js';
import { db, nowIso } from '#lib/server/db.js';
import { requireToken } from '#lib/server/apiAuth.js';
import { getFile, renameFile, moveFile, trashFile, purgeFile } from '#lib/server/files.js';
import { record } from '#lib/server/audit.js';

function raw(userId, id) {
	return db.prepare('SELECT * FROM files WHERE id = ? AND user_id = ?').get(String(id), userId);
}

export async function GET(event) {
	const { user, error } = requireToken(event);
	if (error) return error;
	const file = getFile(user.id, event.params.id);
	if (!file) return json({ error: 'Not found' }, 404);
	return json({ file });
}

export async function PATCH(event) {
	const { user, error } = requireToken(event);
	if (error) return error;
	const row = raw(user.id, event.params.id);
	if (!row) return json({ error: 'Not found' }, 404);
	const body = await event.request.json().catch(() => ({}));

	if (typeof body.name === 'string' && body.name.trim()) {
		renameFile(user.id, row.id, body.name.trim());
	}
	if (typeof body.starred === 'boolean') {
		db.prepare('UPDATE files SET starred = ?, updated_at = ? WHERE id = ? AND user_id = ?').run(
			body.starred ? 1 : 0,
			nowIso(),
			row.id,
			user.id
		);
	}
	if ('parentId' in body) {
		moveFile(user.id, row.id, body.parentId ?? null);
	}
	record({ userId: user.id, action: 'rename', targetId: row.id, targetName: row.name, ip: event.getClientAddress?.() ?? null });
	return json({ file: getFile(user.id, row.id) });
}

export async function DELETE(event) {
	const { user, error } = requireToken(event);
	if (error) return error;
	const row = raw(user.id, event.params.id);
	if (!row) return json({ error: 'Not found' }, 404);
	if (event.url.searchParams.get('purge') === '1' || row.deleted_at) {
		const result = await purgeFile(user.id, row.id);
		if (!result.purged) return json({ error: result.error }, 502);
		record({ userId: user.id, action: 'purge', targetId: row.id, targetName: row.name, ip: event.getClientAddress?.() ?? null });
		return new Response(null, { status: 204 });
	}
	trashFile(user.id, row.id);
	record({ userId: user.id, action: 'trash', targetId: row.id, targetName: row.name, ip: event.getClientAddress?.() ?? null });
	return new Response(null, { status: 204 });
}
