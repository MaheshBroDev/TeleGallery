import { listChats } from '#lib/server/tg/store.js';
import { warmChats } from '#lib/server/tg/account.js';

export function load({ locals }) {
	warmChats(locals.user.id).catch(() => {});
	return { chats: listChats(locals.user.id) };
}
