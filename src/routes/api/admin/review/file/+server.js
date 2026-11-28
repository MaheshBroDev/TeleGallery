import { json, requireAdmin } from '#lib/server/http.js';
import { reviewFile } from '#lib/server/admin.js';
import { describeError } from '#lib/server/tg/errors.js';

export async function GET(event) {
	const { user, error } = requireAdmin(event);
	if (error) return error;
	const p = event.url.searchParams;
	const userId = p.get('userId');
	const chatId = p.get('chatId');
	const messageId = p.get('messageId');
	if (!userId || !chatId || !messageId) return json({ error: 'Missing file reference.' }, 400);
	try {
		const result = await reviewFile(user, userId, {
			chatId,
			messageId,
			reason: p.get('reason'),
			ip: event.getClientAddress?.() ?? null
		});
		if (result.error) return json({ error: result.error }, result.status);
		const body = result.file?.body;
		const bytes = Buffer.isBuffer(body) ? body : Buffer.from(body || '');
		return new Response(bytes, {
			status: 200,
			headers: {
				'content-type': 'application/octet-stream',
				'content-length': String(bytes.length),
				'content-disposition': `inline; filename="review-${messageId}"`,
				'cache-control': 'no-store',
				'x-content-type-options': 'nosniff'
			}
		});
	} catch (err) {
		const { message, status, code } = describeError(err);
		return json({ error: message, code }, status);
	}
}
