import { listSaved, listChats } from '#lib/server/tg/store.js';
import { normalizeFilter, normalizeOrder } from '#lib/server/tg/provider.js';

export async function load({ url, locals }) {
	const filter = normalizeFilter(url.searchParams.get('filter'));
	const order = normalizeOrder(url.searchParams.get('order'));
	const page = listSaved({ userId: locals.user.id, filter, order, limit: 24 });
	const chatTitles = Object.fromEntries(listChats(locals.user.id).map((chat) => [chat.chatId, chat.title]));
	return { filter, order, items: page.items, nextCursor: page.nextCursor, total: page.total, chatTitles };
}
