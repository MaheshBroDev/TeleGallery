import { TgError, humanAuthError } from './errors.js';
import { acquire, release, libs } from './client.js';
import { peerKey, scanDialogs, withPeer } from './peers.js';
import { chatKind, mediaFilter, mediaOf, pickThumb } from './mapping.js';

export { startLogin, submitCode, submitPassword } from './login.js';
export { warmPeers } from './peers.js';

export async function listChats({ session, onProgress } = {}) {
	const client = await acquire(session);
	try {
		const dialogs = await scanDialogs(client, peerKey(session));
		const out = [];
		for (let i = 0; i < dialogs.length; i++) {
			const dialog = dialogs[i];
			const entity = dialog.entity;
			if (!entity) continue;
			const unavailable = Boolean(entity.left || entity.deactivated || entity.kicked);
			out.push({
				chatId: String(entity.id),
				title: dialog.title || dialog.name || String(entity.id),
				kind: chatKind(entity),
				username: entity.username ?? null,
				about: null,
				mediaCount: null,
				unavailable,
				unavailableReason: unavailable
					? entity.deactivated
						? 'This account is no longer active.'
						: 'You are no longer in this chat.'
					: null,
				lastMessageAt: dialog.message?.date ? new Date(dialog.message.date * 1000).toISOString() : null
			});
			onProgress?.({ processed: i + 1, total: dialogs.length });
		}
		return out;
	} catch (error) {
		throw new TgError(humanAuthError(error), { status: 400 });
	} finally {
		release(client);
	}
}

export async function listMedia({ session, chatId, filter = 'all', order = 'desc', offsetId = null, limit = 24 }) {
	const { Api } = await libs();
	const key = peerKey(session);
	const client = await acquire(session);
	try {
		return await withPeer(
			client,
			chatId,
			async (peer) => {
				const wantKind = filter === 'archive' ? 'archive' : filter === 'document' ? 'document' : null;
				const collected = [];
				let cursor = offsetId ? Number(offsetId) : 0;
				let exhausted = false;
				for (let round = 0; round < 6 && collected.length < limit && !exhausted; round++) {
					const messages = await client.getMessages(peer, {
						limit: limit + 1,
						offsetId: cursor || undefined,
						filter: mediaFilter(Api, filter)
					});
					if (!messages.length) {
						exhausted = true;
						break;
					}
					for (const message of messages) {
						const item = mediaOf(message, Api);
						if (!item) continue;
						if (wantKind && item.kind !== wantKind) continue;
						collected.push(item);
					}
					cursor = messages[messages.length - 1].id;
					if (messages.length < limit + 1) exhausted = true;
				}
				const page = collected.slice(0, limit);
				if (order === 'asc') page.reverse();
				const last = page[page.length - 1];
				return {
					items: page,
					nextCursor: !exhausted && last ? String(last.messageId) : null,
					total: null
				};
			},
			key
		);
	} catch (error) {
		if (error instanceof TgError) throw error;
		throw new TgError('That chat could not be read just now.', { status: 502 });
	} finally {
		release(client);
	}
}

export async function thumb({ session, chatId, messageId }) {
	const key = peerKey(session);
	const client = await acquire(session);
	try {
		return await withPeer(
			client,
			chatId,
			async (peer) => {
				const messages = await client.getMessages(peer, { ids: Number(messageId) });
				const message = messages?.[0];
				const size = pickThumb(message?.media);
				if (!size) throw new TgError('That file has no preview.', { status: 404, code: 'no_thumb' });
				const buffer = await client.downloadMedia(message, { thumb: size });
				if (!buffer?.length) throw new TgError('That preview could not be loaded.', { status: 502 });
				return { body: Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer), mime: 'image/jpeg' };
			},
			key
		);
	} finally {
		release(client);
	}
}

export async function* stream({ session, chatId, messageId, offset = 0, limit }) {
	const key = peerKey(session);
	const client = await acquire(session);
	try {
		const message = await withPeer(
			client,
			chatId,
			async (peer) => {
				const messages = await client.getMessages(peer, { ids: Number(messageId) });
				return messages?.[0];
			},
			key
		);
		if (!message?.media) throw new TgError('That file is no longer available.', { status: 409 });
		for await (const chunk of client.iterDownload(message, { offset, limit, requestSize: 262144 })) {
			yield Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
		}
	} finally {
		release(client);
	}
}

export async function download({ session, chatId, messageId }) {
	const key = peerKey(session);
	const client = await acquire(session);
	try {
		const message = await withPeer(
			client,
			chatId,
			async (peer) => {
				const messages = await client.getMessages(peer, { ids: Number(messageId) });
				return messages?.[0];
			},
			key
		);
		if (!message?.media) throw new TgError('That file is no longer available.', { status: 409 });
		const buffer = await client.downloadMedia(message, {});
		if (!buffer) throw new TgError('That file could not be downloaded just now.', { status: 502 });
		return { body: buffer };
	} finally {
		release(client);
	}
}
