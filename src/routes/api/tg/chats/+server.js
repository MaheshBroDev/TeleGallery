import { json, requireUser } from '#lib/server/http.js';
import { listChats } from '#lib/server/tg/store.js';

export async function GET(event) {
	const { user, error } = requireUser(event);
	if (error) return error;
	return json({ chats: listChats(user.id) });
}
