import { json } from '#lib/server/http.js';
import { requireToken } from '#lib/server/apiAuth.js';
import { finalizeUpload } from '#lib/server/upload.js';
import { record } from '#lib/server/audit.js';

export async function POST(event) {
	const { user, error } = requireToken(event);
	if (error) return error;
	const result = await finalizeUpload(event, event.params.id);
	if (result.error) return json({ error: result.error }, result.status || 400);
	record({
		userId: user.id,
		action: 'upload',
		targetId: result.file.id,
		targetName: result.file.name,
		ip: event.getClientAddress?.() ?? null
	});
	return json({ file: result.file });
}
