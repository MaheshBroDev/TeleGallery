import { json, requireAdmin, safeJson } from '#lib/server/http.js';
import { reviewable, reviewChats, reviewMedia } from '#lib/server/admin.js';
import { describeError } from '#lib/server/tg/errors.js';

export async function GET(event) {
	const { error } = requireAdmin(event);
	if (error) return error;
	const userId = event.url.searchParams.get('userId');
	if (!userId) return json({ people: reviewable() });
	return json({ chats: reviewChats(userId) });
}

export async function POST(event) {
	const { user, error } = requireAdmin(event);
	if (error) return error;
	const body = await safeJson(event.request);
	if (!body.userId || !body.chatId) return json({ error: 'Pick a person and a chat first.' }, 400);
	try {
		const result = await reviewMedia(user, body.userId, {
			chatId: String(body.chatId),
			filter: body.filter || 'all',
			reason: body.reason,
			ip: event.getClientAddress?.() ?? null
		});
		if (result.error) return json({ error: result.error }, result.status);
		return json(result);
	} catch (err) {
		const { message, status, code } = describeError(err);
		return json({ error: message, code }, status);
	}
}
