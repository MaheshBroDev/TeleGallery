import crypto from 'node:crypto';
import { mtprotoConfig } from '../storage.js';
import { TgError, humanAuthError } from './errors.js';
import { kindOf } from './provider.js';
import { acquire, release, libs } from './client.js';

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
 * The cache is keyed by the session, not the pooled client, so a client eviction does not
 * pay for the dialog scan again. It is filled once by the chat fetch and reused until the
 * TTL, or until a stale access hash forces one refresh.
 */
const PEER_TTL_MS = 6 * 60 * 60 * 1000;
const PEER_CACHE_MAX = 40;
const PEER_ERROR = /PEER_ID_INVALID|CHANNEL_INVALID|INPUT_ENTITY|Could not find the input entity/i;
const peerCache = new Map();

function sessionKey(session) {
	try {
		return session ? crypto.createHash('sha256').update(String(session)).digest('hex') : null;
	} catch {
		return null;
	}
}

function cacheKey(client) {
	try {
		return sessionKey(client.session?.save?.());
	} catch {
		return null;
	}
}

function cacheEntry(key, now = Date.now()) {
	if (!key) return null;
	let entry = peerCache.get(key);
	if (entry && now - entry.at > PEER_TTL_MS) {
		peerCache.delete(key);
		entry = null;
	}
	if (!entry) {
		entry = { at: now, peers: new Map() };
		peerCache.set(key, entry);
		if (peerCache.size > PEER_CACHE_MAX) {
			const oldest = peerCache.keys().next().value;
			if (oldest !== key) peerCache.delete(oldest);
		}
	}
	return entry;
}

async function rememberDialogs(client, dialogs) {
	const entry = cacheEntry(cacheKey(client));
	if (!entry) return;
	for (const dialog of dialogs) {
		const entity = dialog.entity;
		if (!entity) continue;
		const peer = dialog.inputEntity || (await client.getInputEntity(entity.id).catch(() => null));
		if (peer) entry.peers.set(String(entity.id), peer);
	}
	entry.at = Date.now();
}

const warmed = new Map();
const warmInFlight = new Map();

/**
 * The chat list already pays for getDialogs once. Keep that result in the
 * session-wide peer cache so the first gallery click does not pay for it again.
 * Warm is best effort and throttled; /chats still renders instantly from SQLite.
 */
export async function warmPeers({ session }) {
	const client = await acquire(session);
	try {
		const key = cacheKey(client);
		if (!key) return;
		if (warmInFlight.has(key)) return warmInFlight.get(key);
		const fresh = peerCache.get(key);
		if (fresh && Date.now() - fresh.at < 10 * 60 * 1000) {
			warmed.set(key, Date.now());
			return;
		}
		if (Date.now() - (warmed.get(key) || 0) < 10 * 60 * 1000) return;
		warmed.set(key, Date.now());
		const job = (async () => {
			const dialogs = await client.getDialogs({ limit: 200 });
			await rememberDialogs(client, dialogs);
		})();
		warmInFlight.set(key, job);
		try {
			await job;
		} finally {
			warmInFlight.delete(key);
		}
	} finally {
		release(client);
	}
}

async function peerFor(client, chatId, { force = false } = {}) {
	const id = String(chatId);
	const key = cacheKey(client);
	let entry = cacheEntry(key);
	if (!force && entry?.peers.has(id)) return entry.peers.get(id);
	if (!force && key && warmInFlight.has(key)) {
		try {
			await warmInFlight.get(key);
		} catch {
			/* the warm is best effort; fall through to a direct scan */
		}
		entry = cacheEntry(key);
		if (entry?.peers.has(id)) return entry.peers.get(id);
	}

	let peer = null;
	if (!force) {
		try {
			peer = await client.getInputEntity(id);
		} catch {
			peer = null;
		}
	}
	if (peer) {
		if (!entry) entry = cacheEntry(key);
		entry?.peers.set(id, peer);
		return peer;
	}

	const dialogs = await client.getDialogs({ limit: 200 });
	entry = cacheEntry(key);
	if (entry && force) entry.peers.clear();
	await rememberDialogs(client, dialogs);
	entry = cacheEntry(key);
	peer = entry?.peers.get(id) || null;
	if (!peer) {
		const match = dialogs.find((dialog) => String(dialog.entity?.id) === id);
		peer = match?.inputEntity || (await client.getInputEntity(id).catch(() => null));
	}
	if (!peer) {
		throw new TgError('That chat could not be resolved in Telegram.', { status: 404, code: 'peer_missing' });
	}
	return peer;
}

async function withPeer(client, chatId, run) {
	try {
		return await run(await peerFor(client, chatId));
	} catch (error) {
		if (!PEER_ERROR.test(String(error?.message || error))) throw error;
		peerCache.get(cacheKey(client))?.peers.delete(String(chatId));
		return run(await peerFor(client, chatId, { force: true }));
	}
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
		await rememberDialogs(client, dialogs);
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
		return await withPeer(client, chatId, async (peer) => {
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
		});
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
		return await withPeer(client, chatId, async (peer) => {
			const messages = await client.getMessages(peer, { ids: Number(messageId) });
			const message = messages?.[0];
			const size = pickThumb(message?.media);
			if (!size) throw new TgError('That file has no preview.', { status: 404, code: 'no_thumb' });
			const buffer = await client.downloadMedia(message, { thumb: size });
			if (!buffer?.length) throw new TgError('That preview could not be loaded.', { status: 502 });
			return { body: Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer), mime: 'image/jpeg' };
		});
	} finally {
		release(client);
	}
}

export async function* stream({ session, chatId, messageId, offset = 0, limit }) {
	const client = await acquire(session);
	try {
		const message = await withPeer(client, chatId, async (peer) => {
			const messages = await client.getMessages(peer, { ids: Number(messageId) });
			return messages?.[0];
		});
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
		const message = await withPeer(client, chatId, async (peer) => {
			const messages = await client.getMessages(peer, { ids: Number(messageId) });
			return messages?.[0];
		});
		if (!message?.media) throw new TgError('That file is no longer available.', { status: 409 });
		const buffer = await client.downloadMedia(message, {});
		if (!buffer) throw new TgError('That file could not be downloaded just now.', { status: 502 });
		return { body: buffer };
	} finally {
		release(client);
	}
}
