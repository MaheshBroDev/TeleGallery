import { json } from '#lib/server/http.js';
import { db } from '#lib/server/db.js';
import { requireToken } from '#lib/server/apiAuth.js';
import { streamFile } from '#lib/server/download.js';
import { record } from '#lib/server/audit.js';

async function handle(event) {
	const { user, error } = requireToken(event);
	if (error) return error;
	const row = db.prepare('SELECT * FROM files WHERE id = ? AND user_id = ?').get(event.params.id, user.id);
	if (!row || row.kind !== 'file' || row.deleted_at) return json({ error: 'Not found' }, 404);
	const inline = event.url.searchParams.get('inline') === '1';
	const response = await streamFile(event, row, { inline });
	if (!response) return json({ error: 'That file has no stored content.' }, 404);
	if (!inline && event.request.method === 'GET') {
		record({
			userId: user.id,
			action: 'download',
			targetId: row.id,
			targetName: row.name,
			ip: event.getClientAddress?.() ?? null
		});
	}
	return response;
}

export const GET = handle;
export const HEAD = handle;
