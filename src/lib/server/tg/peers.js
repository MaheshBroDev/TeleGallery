import crypto from 'node:crypto';
import { acquire, release } from './client.js';
import { TgError } from './errors.js';

const PEER_TTL_MS = 6 * 60 * 60 * 1000;
const PEER_CACHE_MAX = 40;
const PEER_WARM_WAIT_MS = 1500;
const PEER_ERROR = /PEER_ID_INVALID|CHANNEL_INVALID|INPUT_ENTITY|Could not find the input entity/i;

/** Session string -> { at, scannedAt, peers }. Keyed by the account's session, not the
 * pooled client, so reconnecting does not throw the access hashes away. */
const peerCache = new Map();
const warmInFlight = new Map();
const scanInFlight = new Map();
const peerScanInFlight = new Map();

export function peerKey(session) {
	if (!session) return null;
	try {
		return crypto.createHash('sha256').update(String(session)).digest('hex');
	} catch {
		return null;
	}
}

function clientKey(client) {
	try {
		return peerKey(client?.session?.save?.());
	} catch {
		return null;
	}
}

function touch(key, entry) {
	peerCache.delete(key);
	peerCache.set(key, entry);
}

function entryFor(key, now = Date.now()) {
	if (!key) return null;
	let entry = peerCache.get(key);
	if (entry && now - entry.at > PEER_TTL_MS) {
		peerCache.delete(key);
		entry = null;
	}
	if (!entry) {
		entry = { at: now, scannedAt: 0, peers: new Map() };
		peerCache.set(key, entry);
		if (peerCache.size > PEER_CACHE_MAX) {
			for (const oldest of peerCache.keys()) {
				if (oldest !== key) {
					peerCache.delete(oldest);
					break;
				}
			}
		}
	} else {
		touch(key, entry);
	}
	return entry;
}

export function hasFreshPeers(key, now = Date.now()) {
	const entry = key ? peerCache.get(key) : null;
	return Boolean(entry && entry.peers.size && entry.scannedAt && now - entry.scannedAt < PEER_TTL_MS);
}

export async function rememberDialogs(client, dialogs, key) {
	const entry = entryFor(key ?? clientKey(client));
	if (!entry) return;
	for (const dialog of dialogs) {
		const entity = dialog.entity;
		if (!entity) continue;
		const peer = dialog.inputEntity || (await client.getInputEntity(entity.id).catch(() => null));
		if (peer) entry.peers.set(String(entity.id), peer);
	}
	entry.at = Date.now();
	entry.scannedAt = entry.at;
}

function scanOnce(client, key, flights) {
	const existing = flights.get(key);
	if (existing) return existing;
	const job = (async () => {
		try {
			const dialogs = await client.getDialogs({ limit: 200 });
			await rememberDialogs(client, dialogs, key);
			return dialogs;
		} finally {
			flights.delete(key);
		}
	})();
	flights.set(key, job);
	return job;
}

/** One dialog scan serves the warm, the chat list and the explicit fetch together. */
export function scanDialogs(client, key) {
	if (!key) {
		return client.getDialogs({ limit: 200 }).then(async (dialogs) => {
			await rememberDialogs(client, dialogs);
			return dialogs;
		});
	}
	return scanOnce(client, key, scanInFlight);
}

function scanPeerDialogs(client, key) {
	if (!key) return scanDialogs(client, key);
	return scanOnce(client, key, peerScanInFlight);
}

function settleWithin(promise, ms) {
	return new Promise((resolve) => {
		const timer = setTimeout(resolve, ms);
		timer.unref?.();
		promise.then(
			() => {
				clearTimeout(timer);
				resolve();
			},
			() => {
				clearTimeout(timer);
				resolve();
			}
		);
	});
}

/**
 * The chat list already paid for getDialogs; keep that result for the first gallery
 * click. Checked before acquire, so folder navigation does not open a socket for a
 * warm that is already fresh. A failed scan leaves the cache unmarked and retries.
 */
export async function warmPeers({ session } = {}) {
	const key = peerKey(session);
	if (!key) return;
	if (hasFreshPeers(key)) return;
	const existing = warmInFlight.get(key);
	if (existing) return existing;
	const job = (async () => {
		const client = await acquire(session);
		try {
			return await scanDialogs(client, key);
		} finally {
			release(client);
		}
	})();
	warmInFlight.set(key, job);
	try {
		await job;
	} finally {
		warmInFlight.delete(key);
	}
}

async function peerFor(client, chatId, { force = false, key = null } = {}) {
	const id = String(chatId);
	const cacheId = key ?? clientKey(client);
	let entry = entryFor(cacheId);
	if (!force && entry?.peers.has(id)) return entry.peers.get(id);
	if (!force && cacheId && warmInFlight.has(cacheId)) {
		await settleWithin(warmInFlight.get(cacheId), PEER_WARM_WAIT_MS);
		entry = entryFor(cacheId);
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
		if (!entry) entry = entryFor(cacheId);
		entry?.peers.set(id, peer);
		return peer;
	}

	const dialogs = await scanPeerDialogs(client, cacheId);
	entry = entryFor(cacheId);
	peer = entry?.peers.get(id) || null;
	if (!peer) {
		const match = dialogs.find((dialog) => String(dialog.entity?.id) === id);
		peer = match?.inputEntity || (await client.getInputEntity(id).catch(() => null));
		if (peer && entry) entry.peers.set(id, peer);
	}
	if (!peer) {
		throw new TgError('That chat could not be resolved in Telegram.', { status: 404, code: 'peer_missing' });
	}
	return peer;
}

export async function withPeer(client, chatId, run, key = null) {
	const cacheId = key ?? clientKey(client);
	try {
		return await run(await peerFor(client, chatId, { key: cacheId }));
	} catch (error) {
		if (!PEER_ERROR.test(String(error?.message || error))) throw error;
		peerCache.get(cacheId)?.peers.delete(String(chatId));
		return run(await peerFor(client, chatId, { force: true, key: cacheId }));
	}
}
