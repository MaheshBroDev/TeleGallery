import { json } from '#lib/server/http.js';
import { requireToken } from '#lib/server/apiAuth.js';
import { receiveChunk } from '#lib/server/upload.js';

export async function PUT(event) {
	const { user, error } = requireToken(event);
	if (error) return error;
	const index = Number(event.params.index);
	const result = await receiveChunk(event, { fileId: event.params.id, index });
	if (result.error) return json({ error: result.error }, result.status || 400);
	return json(result);
}
