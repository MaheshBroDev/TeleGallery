import { json, requireUser } from '#lib/server/http.js';
import { getMedia, getChat } from '#lib/server/tg/store.js';
import { accountContext } from '#lib/server/tg/account.js';
import { TgError } from '#lib/server/tg/errors.js';
import { parseRange } from '#lib/server/naming.js';

const PREVIEWABLE = new Set(['image', 'video', 'audio']);

function bodyOf(iterator) {
	return new ReadableStream({
		async pull(controller) {
			try {
				const { done, value } = await iterator.next();
				if (done) {
					controller.close();
					return;
				}
				controller.enqueue(new Uint8Array(value));
			} catch (error) {
				controller.error(error);
			}
		},
		async cancel() {
			await iterator.return?.();
		}
	});
}

async function handle(event) {
	const { user, error } = requireUser(event);
	if (error) return error;
	const chat = getChat(user.id, event.params.chat);
	if (!chat) return json({ error: 'This chat is not in your list any more.' }, 404);
	if (chat.unavailable) return json({ error: chat.unavailableReason || 'This chat is unavailable.' }, 409);
	const item = getMedia(user.id, event.params.chat, event.params.message);
	if (!item) return json({ error: 'That file is not in your library any more.' }, 404);
	if (!item.available) return json({ error: 'That file is no longer available.' }, 409);

	const total = Number(item.size) || 0;
	const forceDownload = event.url.searchParams.get('download') === '1';
	const inline = !forceDownload && (event.url.searchParams.get('inline') === '1' || PREVIEWABLE.has(item.kind));
	const range = total > 0 ? parseRange(event.request.headers.get('range'), total) : null;
	if (range?.unsatisfiable) {
		return new Response(null, {
			status: 416,
			headers: { 'content-range': `bytes */${total}`, 'accept-ranges': 'bytes' }
		});
	}
	const start = range ? range.start : 0;
	const end = total > 0 ? (range ? range.end : total - 1) : null;
	const length = end === null ? null : end - start + 1;

	const filename = encodeURIComponent(item.name || 'file');
	const headers = new Headers({
		'content-type': item.mime || 'application/octet-stream',
		'content-disposition': `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${filename}`,
		'cache-control': 'private, max-age=3600',
		'x-content-type-options': 'nosniff'
	});
	if (total > 0) headers.set('accept-ranges', 'bytes');
	if (length !== null) headers.set('content-length', String(length));
	if (range) headers.set('content-range', `bytes ${start}-${end}/${total}`);

	if (event.request.method === 'HEAD') {
		return new Response(null, { status: range ? 206 : 200, headers });
	}

	let session;
	let provider;
	try {
		({ session, provider } = await accountContext(user.id));
	} catch (err) {
		if (err instanceof TgError) return json({ error: err.message }, err.status);
		return json({ error: 'That file could not be opened just now.' }, 502);
	}

	if (typeof provider.stream === 'function') {
		const iterator = provider.stream({
			session,
			chatId: event.params.chat,
			messageId: item.messageId,
			offset: start,
			limit: length ?? undefined
		});
		return new Response(bodyOf(iterator), { status: range ? 206 : 200, headers });
	}

	try {
		const downloaded = await provider.download({
			session,
			chatId: event.params.chat,
			messageId: item.messageId
		});
		const buffer = Buffer.isBuffer(downloaded.body) ? downloaded.body : Buffer.from(downloaded.body);
		const slice = buffer.subarray(start, end === null ? undefined : end + 1);
		if (!headers.has('content-length')) headers.set('content-length', String(slice.length));
		return new Response(slice, { status: range ? 206 : 200, headers });
	} catch (err) {
		if (err instanceof TgError) return json({ error: err.message }, err.status);
		return json({ error: 'That file could not be downloaded just now.' }, 502);
	}
}

export const GET = handle;
export const HEAD = handle;
