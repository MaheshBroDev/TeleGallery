import { json } from '#lib/server/http.js';
import { requireToken } from '#lib/server/apiAuth.js';
import { initUpload, MAX_CHUNK_BYTES } from '#lib/server/upload.js';
import { partsFor } from '#lib/server/apiUpload.js';

export async function POST(event) {
	const { user, error } = requireToken(event);
	if (error) return error;
	const body = await event.request.json().catch(() => ({}));
	const size = Number(body.size);
	if (!body.name || !Number.isFinite(size) || size <= 0) {
		return json({ error: 'Send a name and a size in bytes.' }, 400);
	}
	const started = initUpload(user.id, {
		parentId: body.parentId ?? null,
		name: String(body.name),
		size,
		mime: body.mime || 'application/octet-stream',
		totalParts: partsFor(size)
	});
	return json(
		{
			uploadId: started.id,
			name: started.name,
			partSize: MAX_CHUNK_BYTES,
			parts: started.totalParts,
			put: `/api/v1/uploads/${started.id}/parts/{index}`,
			complete: `/api/v1/uploads/${started.id}/complete`
		},
		201
	);
}
