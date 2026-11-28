import { json } from '#lib/server/http.js';
import { requireToken } from '#lib/server/apiAuth.js';
import { usage, listFolder } from '#lib/server/files.js';

export async function GET(event) {
	const { user, error } = requireToken(event);
	if (error) return error;
	return json({
		user: { id: user.id, username: user.username, firstName: user.firstName, lastName: user.lastName },
		usage: usage(user.id),
		root: listFolder(user.id, null).length
	});
}
