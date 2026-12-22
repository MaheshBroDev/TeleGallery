import { json } from '#lib/server/http.js';
import { requireToken } from '#lib/server/apiAuth.js';
import { pendingUpload, purgeFile } from '#lib/server/files.js';
import { apiUploadShape } from '#lib/server/apiUpload.js';

export async function GET(event) {
	const { user, error } = requireToken(event);
	if (error) return error;
	const shape = apiUploadShape(user.id, event.params.id);
	if (!shape) return json({ error: 'Upload not found.' }, 404);
	return json(shape);
}

export async function DELETE(event) {
	const { user, error } = requireToken(event);
	if (error) return error;
	const row = pendingUpload(user.id, event.params.id);
	if (!row) return json({ error: 'Upload not found.' }, 404);
	const result = await purgeFile(user.id, row.id);
	if (!result?.purged) {
		return json({ error: result?.error || 'Could not abort the upload.' }, 502);
	}
	return json({ aborted: true, uploadId: row.id });
}
