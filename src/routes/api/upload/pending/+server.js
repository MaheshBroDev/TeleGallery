import { json, requireUser } from '#lib/server/http.js';
import { listPending } from '#lib/server/files.js';

export async function GET(event) {
	const { user, error } = requireUser(event);
	if (error) return error;
	return json({ uploads: listPending(user.id) });
}
