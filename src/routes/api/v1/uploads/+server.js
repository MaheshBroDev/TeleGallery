import { json } from '#lib/server/http.js';
import { requireToken } from '#lib/server/apiAuth.js';
import { initUpload } from '#lib/server/upload.js';
import { partsFor, apiUploadShape, listApiUploads } from '#lib/server/apiUpload.js';

export async function GET(event) {
	const { user, error } = requireToken(event);
	if (error) return error;
	return json({ uploads: listApiUploads(user.id) });
}

export async function POST(event) {
	const { user, error } = requireToken(event);
	if (error) return error;
	const body = await event.request.json().catch(() => ({}));
	const size = Number(body.size);
	if (!body.name || !Number.isFinite(size) || size <= 0) {
		return json({ error: 'Send a name and a size in bytes.' }, 400);
	}
	const fingerprint = typeof body.fingerprint === 'string' && body.fingerprint.trim()
		? body.fingerprint.trim().slice(0, 128)
		: null;
	const started = initUpload(user.id, {
		parentId: body.parentId ?? null,
		name: String(body.name),
		size,
		mime: body.mime || 'application/octet-stream',
		totalParts: partsFor(size),
		fingerprint
	});
	return json(apiUploadShape(user.id, started.id), 201);
}
