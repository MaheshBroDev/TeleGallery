import { error } from '@sveltejs/kit';
import { getChat, countsByKind } from '#lib/server/tg/store.js';
import { readMedia } from '#lib/server/tg/account.js';
import { normalizeFilter, normalizeOrder } from '#lib/server/tg/provider.js';
import { TgError } from '#lib/server/tg/errors.js';

export async function load({ params, url, locals }) {
	const chat = getChat(locals.user.id, params.id);
	if (!chat) error(404, 'That chat is not in your list any more.');
	const filter = normalizeFilter(url.searchParams.get('filter'));
	const order = normalizeOrder(url.searchParams.get('order'));
	if (chat.unavailable) {
		return { chat, filter, order, items: [], nextCursor: null, stale: false, counts: countsByKind(locals.user.id, params.id), blocked: chat.unavailableReason };
	}
	try {
		const page = await readMedia(locals.user.id, params.id, { filter, order, limit: 24 });
		return {
			chat,
			filter,
			order,
			items: page.items,
			nextCursor: page.nextCursor,
			stale: page.stale,
			counts: countsByKind(locals.user.id, params.id),
			blocked: null
		};
	} catch (err) {
		const message = err instanceof TgError ? err.message : 'That chat could not be opened just now.';
		return {
			chat,
			filter,
			order,
			items: [],
			nextCursor: null,
			stale: false,
			counts: countsByKind(locals.user.id, params.id),
			blocked: message
		};
	}
}
