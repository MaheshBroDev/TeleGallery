import { getAccount, getChat, upsertMedia, favoriteIds, listChatMedia } from './store.js';
import { open } from './crypto.js';
import { getProviderByName } from './provider.js';
import { TgError } from './errors.js';

export async function accountContext(userId) {
	const account = getAccount(userId);
	if (!account || account.status !== 'ready') {
		throw new TgError('Connect your own Telegram account first.', { status: 401, code: 'no_account' });
	}
	const session = open(account.sessionSealed);
	if (!session) {
		throw new TgError('Your Telegram sign-in could not be opened. Connect again.', { status: 401, code: 'session_lost' });
	}
	const provider = await getProviderByName(account.provider);
	return { account, session, provider };
}

export async function warmChats(userId) {
	const account = getAccount(userId);
	if (!account || account.status !== 'ready') return;
	const { session, provider } = await accountContext(userId);
	if (provider.warmPeers) await provider.warmPeers({ session });
}

export async function readMedia(
	userId,
	chatId,
	{ filter = 'all', order = 'desc', offsetId = null, limit = 24, fresh = false } = {}
) {
	const chat = getChat(userId, chatId);
	if (!chat) throw new TgError('This chat is not in your list any more.', { status: 404 });
	if (chat.unavailable) {
		throw new TgError(chat.unavailableReason || 'This chat is unavailable.', { status: 409, code: 'unavailable' });
	}

	// The stored rows are only a window of the chat, so an "Oldest" first page from
	// SQLite can be a different set than the provider's oldest page. Cache only Newest.
	if (!fresh && !offsetId && order !== 'asc') {
		const cached = listChatMedia(userId, chatId, { filter, order, limit });
		if (cached.items.length) {
			const favorites = favoriteIds(userId, chatId, cached.items.map((item) => item.messageId));
			return {
				items: cached.items.map((item) => ({ ...item, chatId: String(chatId), favorite: favorites.has(item.messageId) })),
				// The stored cursor is this cache's id, not the provider's format. Give the
				// fresh response the job of supplying a cursor that "Load more" can use.
				nextCursor: null,
				total: null,
				chat,
				stale: true
			};
		}
	}

	const { session, provider } = await accountContext(userId);
	const page = await provider.listMedia({ session, chatId, filter, order, offsetId, limit });
	upsertMedia(userId, chatId, page.items);
	const favorites = favoriteIds(userId, chatId, page.items.map((item) => item.messageId));
	const items = page.items.map((item) => ({
		...item,
		chatId: String(chatId),
		favorite: favorites.has(item.messageId)
	}));
	return { items, nextCursor: page.nextCursor ?? null, total: page.total ?? null, chat, stale: false };
}
