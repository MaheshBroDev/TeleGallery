import { json, requireUser, safeJson } from '#lib/server/http.js';
import { pendingUpload, purgeFile } from '#lib/server/files.js';

export async function POST(event) {
	const { user, error } = requireUser(event);
	if (error) return error;
	const body = await safeJson(event.request);
	if (!body.fileId || !pendingUpload(user.id, body.fileId)) {
		return json({ error: 'No pending upload with that id' }, 404);
	}
	const result = await purgeFile(user.id, body.fileId);
	if (!result.purged) return json({ error: result.error }, 502);
	return json({ ok: true });
}
