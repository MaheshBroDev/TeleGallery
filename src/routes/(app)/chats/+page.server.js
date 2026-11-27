import { listChats } from '#lib/server/tg/store.js';

export async function load({ locals }) {
	return { chats: listChats(locals.user.id) };
}
