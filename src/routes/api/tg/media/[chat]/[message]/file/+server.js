import { json, requireUser } from '#lib/server/http.js';
import { getMedia, getChat } from '#lib/server/tg/store.js';
import { accountContext } from '#lib/server/tg/account.js';
import { TgError } from '#lib/server/tg/errors.js';

async function handle(event) {
	const { user, error } = requireUser(event);
	if (error) return error;
	const chat = getChat(user.id, event.params.chat);
	if (!chat) return json({ error: 'This chat is not in your list any more.' }, 404);
	if (chat.unavailable) return json({ error: chat.unavailableReason || 'This chat is unavailable.' }, 409);
	const item = getMedia(user.id, event.params.chat, event.params.message);
	if (!item) return json({ error: 'That file is not in your library any more.' }, 404);
	if (!item.available) return json({ error: 'That file is no longer available.' }, 409);
	try {
		const { session, provider } = await accountContext(user.id);
		const downloaded = await provider.download({
			session,
			chatId: event.params.chat,
			messageId: item.messageId
		});
		const body = Buffer.isBuffer(downloaded.body) ? downloaded.body : Buffer.from(downloaded.body);
		if (event.request.method === 'HEAD') {
			return new Response(null, {
				status: 200,
				headers: { 'content-type': item.mime || 'application/octet-stream', 'content-length': String(body.length) }
			});
		}
		return new Response(body, {
			status: 200,
			headers: {
				'content-type': item.mime || 'application/octet-stream',
				'content-length': String(body.length),
				'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(item.name || 'file')}`,
				'cache-control': 'private, no-store'
			}
		});
	} catch (err) {
		if (err instanceof TgError) return json({ error: err.message }, err.status);
		return json({ error: 'That file could not be downloaded just now.' }, 502);
	}
}

export const GET = handle;
export const HEAD = handle;
