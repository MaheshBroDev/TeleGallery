import { json, requireUser } from '#lib/server/http.js';
import { listSaved } from '#lib/server/tg/store.js';
import { normalizeFilter, normalizeOrder } from '#lib/server/tg/provider.js';

export async function GET(event) {
	const { user, error } = requireUser(event);
	if (error) return error;
	const page = listSaved({
		userId: user.id,
		filter: normalizeFilter(event.url.searchParams.get('filter')),
		order: normalizeOrder(event.url.searchParams.get('order')),
		cursor: event.url.searchParams.get('cursor'),
		limit: Math.min(60, Math.max(6, Number(event.url.searchParams.get('limit')) || 24))
	});
	return json(page);
}
