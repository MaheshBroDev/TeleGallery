import { json, requireUser } from '#lib/server/http.js';
import { readMedia } from '#lib/server/tg/account.js';
import { countsByKind } from '#lib/server/tg/store.js';
import { normalizeFilter, normalizeOrder } from '#lib/server/tg/provider.js';
import { describeError } from '#lib/server/tg/errors.js';

export async function GET(event) {
	const { user, error } = requireUser(event);
	if (error) return error;
	const filter = normalizeFilter(event.url.searchParams.get('filter'));
	const order = normalizeOrder(event.url.searchParams.get('order'));
	const limit = Math.min(60, Math.max(6, Number(event.url.searchParams.get('limit')) || 24));
	try {
		const page = await readMedia(user.id, event.params.id, {
			filter,
			order,
			offsetId: event.url.searchParams.get('cursor'),
			limit,
			fresh: event.url.searchParams.get('fresh') === '1'
		});
		return json({
			items: page.items,
			nextCursor: page.nextCursor,
			total: page.total,
			stale: page.stale,
			filter,
			order,
			counts: countsByKind(user.id, event.params.id)
		});
	} catch (err) {
		const { message, status, code } = describeError(err);
		return json({ error: message, code }, status);
	}
}
