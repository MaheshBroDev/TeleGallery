import { listChats } from '#lib/server/tg/store.js';
import { warmChats } from '#lib/server/tg/account.js';

export function load({ locals }) {
	const chats = listChats(locals.user.id);
	if (chats.length) {
		warmChats(locals.user.id).catch((error) =>
			console.warn('[tg] chat warm failed:', error?.message || error)
		);
	}
	return { chats };
}
