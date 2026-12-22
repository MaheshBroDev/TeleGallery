import { json, requireUser } from '#lib/server/http.js';
import { uploadStatus } from '#lib/server/files.js';

export async function GET(event) {
	const { user, error } = requireUser(event);
	if (error) return error;
	const fileId = event.url.searchParams.get('fileId');
	if (!fileId) return json({ error: 'fileId is required' }, 400);
	const status = uploadStatus(user.id, fileId);
	if (!status) return json({ error: 'No pending upload with that id' }, 404);
	return json(status);
}
