import { mtprotoConfig } from '../storage.js';
import { TgError, humanAuthError } from './errors.js';
import { kindOf } from './provider.js';
import { acquire, release, withClient, libs } from './client.js';

const pending = new Map();

/**
 * A login keeps its client open: Telegram binds phone_code_hash to the auth key that
 * requested it, so signing in on a fresh connection is rejected. Holds one socket per
 * half-finished login, dropped after ten minutes. In-memory, so one replica only.
 */
function hold(client, details) {
	const key = `si_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
	pending.set(key, { ...details, client, at: Date.now() });
	const abandon = setTimeout(() => {
		const entry = pending.get(key);
		if (!entry) return;
		pending.delete(key);
		entry.client.disconnect().catch(() => {});
	}, 10 * 60 * 1000);
	abandon.unref?.();
	return key;
}


async function connect(sessionString = '') {
	const { apiId, apiHash, missing } = mtprotoConfig();
	if (missing.length) {
		throw new TgError('Telegram sign-in needs the app credentials before it can start.', {
			status: 501,
			code: 'not_configured'
		});
	}
	const { TelegramClient, StringSession } = await libs();
	const client = new TelegramClient(new StringSession(sessionString), apiId, apiHash, {
		connectionRetries: 3,
		autoReconnect: false,
		requestRetries: 2,
		timeout: 20000
	});
	await client.connect();
	return client;
}
/** Telegram's own word for a refusal, carried to the API as a machine-facing code. */
function telegramCode(error) {
	const raw = String(error?.errorMessage || '');
	return /^[A-Z_]+$/.test(raw) ? raw : null;
}

function profileOf(user) {
	const name = [user?.firstName, user?.lastName].filter(Boolean).join(' ') || user?.username || 'Telegram user';
	return {
		tgUserId: user?.id ? String(user.id) : null,
		username: user?.username ?? null,
		displayName: name
	};
}

export async function startLogin({ phone }) {
	const digits = String(phone || '').replace(/[\s()-]/g, '');
	if (!/^\+\d{8,15}$/.test(digits)) {
		throw new TgError('Enter your number with the country code, like +14155550123.');
	}
	const { apiId, apiHash } = mtprotoConfig();
	const client = await connect();
	try {
		const sent = await client.sendCode({ apiId, apiHash }, digits);
		const state = {
			phone: digits,
			phoneCodeHash: sent.phoneCodeHash,
			isCodeViaApp: Boolean(sent.isCodeViaApp)
		};
		return { step: 'code', state: { ...state, loginKey: hold(client, { apiId, apiHash, state }) } };
	} catch (error) {
		await client.disconnect().catch(() => {});
		throw new TgError(humanAuthError(error), { status: 400, code: telegramCode(error) });
	}
}

export async function submitCode({ state, code }) {
	const key = state?.loginKey;
	const entry = key ? pending.get(key) : null;
	if (!entry || Date.now() - entry.at > 10 * 60 * 1000) {
		if (entry) {
			pending.delete(key);
			entry.client.disconnect().catch(() => {});
		}
		throw new TgError('That sign-in expired. Ask Telegram for a new code.', { status: 410 });
	}
	const { client } = entry;
	try {
		const { Api } = await libs();
		const auth = await client.invoke(
			new Api.auth.SignIn({
				phoneNumber: entry.state.phone,
				phoneCodeHash: entry.state.phoneCodeHash,
				phoneCode: String(code || '').trim()
			})
		);
		const user = auth?.user;
		const session = client.session.save();
		pending.delete(key);
		await client.disconnect().catch(() => {});
		return { step: 'ready', state: {}, session, profile: profileOf(user) };
	} catch (error) {
		const raw = String(error?.errorMessage || error?.message || '');
		if (/SESSION_PASSWORD_NEEDED/i.test(raw)) {
			pending.delete(key);
			return { step: 'password', state: { ...entry.state, passwordKey: hold(client, entry) } };
		}
		pending.delete(key);
		await client.disconnect().catch(() => {});
		console.error('[tg] sign-in failed:', raw || error);
		throw new TgError(humanAuthError(error), { status: 400, code: telegramCode(error) });
	}
}

export async function submitPassword({ state, password }) {
	const entry = pending.get(state?.passwordKey);
	if (!entry || Date.now() - entry.at > 10 * 60 * 1000) {
		throw new TgError('That sign-in expired. Ask Telegram for a new code.', { status: 410 });
	}
	pending.delete(state.passwordKey);
	try {
		const user = await entry.client.signInWithPassword(
			{ apiId: entry.apiId, apiHash: entry.apiHash },
			{
				password: async () => String(password || ''),
				onError: async (err) => {
					throw err;
				}
			}
		);
		const session = entry.client.session.save();
		return { step: 'ready', state: {}, session, profile: profileOf(user) };
	} catch (error) {
		throw new TgError(humanAuthError(error), { status: 400, code: telegramCode(error) });
	} finally {
		await entry.client.disconnect().catch(() => {});
	}
}

/**
 * Telegram only accepts a bare chat id when the client already knows the peer's access
 * hash, and a fresh session knows nothing. Dialogs carry every hash the account can see.
 */
const peers = new WeakMap();

async function peerFor(client, chatId) {
	const id = String(chatId);
	let cached = peers.get(client);
	if (!cached) {
		cached = new Map();
		peers.set(client, cached);
	}
	if (cached.has(id)) return cached.get(id);
	let peer;
	try {
		peer = await client.getInputEntity(id);
	} catch {
		await client.getDialogs({ limit: 200 });
		peer = await client.getInputEntity(id);
	}
	if (peer) cached.set(id, peer);
	return peer;
}

function chatKind(entity) {
	if (entity?.className === 'Channel' || entity?.className === 'ChannelForbidden') {
		return entity.megagroup ? 'group' : 'channel';
	}
	if (entity?.className === 'Chat' || entity?.className === 'ChatForbidden') return 'group';
	if (entity?.className === 'User') return 'user';
	return 'channel';
}

export async function listChats({ session, onProgress } = {}) {
	const client = await acquire(session);
	try {
		const dialogs = await client.getDialogs({ limit: 200 });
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

function mediaFilter(Api, filter) {
	if (filter === 'image') return new Api.InputMessagesFilterPhotos();
	if (filter === 'video') return new Api.InputMessagesFilterVideo();
	if (filter === 'audio') return new Api.InputMessagesFilterMusic();
	if (filter === 'document' || filter === 'archive') return new Api.InputMessagesFilterDocument();
	return undefined;
}

function mediaOf(message, Api) {
	const media = message?.media;
	if (!media || media.className === 'MessageMediaWebPage' || media.className === 'MessageMediaEmpty') return null;
	const doc = media.document;
	const photo = media.photo;
	const name =
		doc?.attributes?.find((a) => a.className === 'DocumentAttributeFilename')?.fileName ||
		(photo ? `photo-${message.id}.jpg` : `file-${message.id}`);
	const mime = doc?.mimeType || (photo ? 'image/jpeg' : 'application/octet-stream');
	const size = Number(doc?.size || 0);
	const videoAttr = doc?.attributes?.find((a) => a.className === 'DocumentAttributeVideo');
	const audioAttr = doc?.attributes?.find((a) => a.className === 'DocumentAttributeAudio');
	return {
		messageId: message.id,
		kind: kindOf(mime, name),
		name,
		mime,
		size,
		duration: videoAttr?.duration ?? audioAttr?.duration ?? null,
		width: videoAttr?.w ?? null,
		height: videoAttr?.h ?? null,
		postedAt: new Date((message.date || 0) * 1000).toISOString(),
		available: true,
		hasThumb: Boolean(doc?.thumbs?.length || photo?.sizes?.length)
	};
}

export async function listMedia({ session, chatId, filter = 'all', order = 'desc', offsetId = null, limit = 24 }) {
	const { Api } = await libs();
	const client = await acquire(session);
	try {
		const peer = await peerFor(client, chatId);
		const wantArchive = filter === 'archive';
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
				if (wantArchive && item.kind !== 'archive') continue;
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
	} catch (error) {
		if (error instanceof TgError) throw error;
		throw new TgError('That chat could not be read just now.', { status: 502 });
	} finally {
		release(client);
	}
}

function pickThumb(media) {
	const sizes = [...(media?.document?.thumbs || []), ...(media?.photo?.sizes || [])];
	const measured = sizes.filter((s) => Number(s?.w) > 0 && Number(s?.h) > 0);
	if (!measured.length) return sizes[0] || null;
	const small = measured.filter((s) => Math.max(s.w, s.h) <= 320);
	const candidates = small.length ? small : measured;
	return candidates.sort((a, b) => b.w * b.h - a.w * a.h)[0];
}

export async function thumb({ session, chatId, messageId }) {
	const client = await acquire(session);
	try {
		const peer = await peerFor(client, chatId);
		const messages = await client.getMessages(peer, { ids: Number(messageId) });
		const message = messages?.[0];
		const size = pickThumb(message?.media);
		if (!size) throw new TgError('That file has no preview.', { status: 404, code: 'no_thumb' });
		const buffer = await client.downloadMedia(message, { thumb: size });
		if (!buffer?.length) throw new TgError('That preview could not be loaded.', { status: 502 });
		return { body: Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer), mime: 'image/jpeg' };
	} finally {
		release(client);
	}
}

export async function* stream({ session, chatId, messageId, offset = 0, limit }) {
	const client = await acquire(session);
	try {
		const peer = await peerFor(client, chatId);
		const messages = await client.getMessages(peer, { ids: Number(messageId) });
		const message = messages?.[0];
		if (!message?.media) throw new TgError('That file is no longer available.', { status: 409 });
		for await (const chunk of client.iterDownload(message, { offset, limit, requestSize: 262144 })) {
			yield Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
		}
	} finally {
		release(client);
	}
}

export async function download({ session, chatId, messageId }) {
	const client = await acquire(session);
	try {
		const peer = await peerFor(client, chatId);
		const messages = await client.getMessages(peer, { ids: Number(messageId) });
		const message = messages?.[0];
		if (!message?.media) throw new TgError('That file is no longer available.', { status: 409 });
		const buffer = await client.downloadMedia(message, {});
		if (!buffer) throw new TgError('That file could not be downloaded just now.', { status: 502 });
		return { body: buffer };
	} finally {
		release(client);
	}
}
