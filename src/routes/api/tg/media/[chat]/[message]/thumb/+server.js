import fs from 'node:fs';
import { json, requireUser } from '#lib/server/http.js';
import { getMedia, getChat } from '#lib/server/tg/store.js';
import { accountContext } from '#lib/server/tg/account.js';
import { TgError } from '#lib/server/tg/errors.js';
import { thumbPath, freshThumb, writeThumb, sweepSometimes } from '#lib/server/tg/thumbs.js';

function image(body, state, method) {
	const headers = {
		'content-type': 'image/jpeg',
		'content-length': String(body.length),
		'cache-control': 'private, max-age=2592000, immutable',
		'x-thumb': state
	};
	return new Response(method === 'HEAD' ? null : body, { status: 200, headers });
}

export async function GET(event) {
	const { user, error } = requireUser(event);
	if (error) return error;
	const chat = getChat(user.id, event.params.chat);
	if (!chat) return json({ error: 'This chat is not in your list any more.' }, 404);
	const item = getMedia(user.id, event.params.chat, event.params.message);
	if (!item) return json({ error: 'That file is not in your library any more.' }, 404);

	sweepSometimes();
	const file = thumbPath(user.id, event.params.chat, item.messageId);
	const cached = freshThumb(file);
	if (cached) return image(fs.readFileSync(file), 'hit', event.request.method);

	try {
		const { session, provider } = await accountContext(user.id);
		const preview = await provider.thumb({
			session,
			chatId: event.params.chat,
			messageId: item.messageId
		});
		if (!preview?.body?.length) return json({ error: 'That file has no preview.' }, 404);
		writeThumb(file, preview.body);
		return image(preview.body, 'miss', event.request.method);
	} catch (err) {
		if (err instanceof TgError) return json({ error: err.message }, err.status);
		return json({ error: 'That preview could not be loaded.' }, 502);
	}
}

export const HEAD = GET;
