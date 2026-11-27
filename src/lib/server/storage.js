import { BOT_TOKEN, STORAGE_CHAT_ID } from './config.js';

/**
 * Where a chunk is written. `telegram` uses the shared bot chat, `local` keeps the
 * file on this server, and `mtproto` is reserved for one session per account (each
 * user's own Telegram login) and is not wired to a client yet.
 */
const KNOWN = new Set(['local', 'telegram', 'mtproto']);

export function storageMode(env = process.env) {
	const declared = (env.STORAGE_MODE || '').toLowerCase();
	if (KNOWN.has(declared)) return declared;
	return (env.TELEGRAM_BOT_TOKEN || '').trim() ? 'telegram' : 'local';
}

export function mtprotoConfig(env = process.env) {
	const apiId = Number(env.MT_API_ID || 0);
	const apiHash = String(env.MT_API_HASH || '').trim();
	const missing = [];
	if (!apiId) missing.push('MT_API_ID');
	if (!apiHash) missing.push('MT_API_HASH');
	return { apiId, apiHash, missing, ready: missing.length === 0 };
}

/** `host:port:secret,host:port:secret` — MTProxy endpoints, rotated per session. */
export function parseProxies(raw = process.env.MTPROXY_LIST || '') {
	return String(raw)
		.split(',')
		.map((entry) => entry.trim())
		.filter(Boolean)
		.map((entry) => {
			const [host, port, secret] = entry.split(':');
			const parsedPort = Number(port);
			if (!host || !Number.isInteger(parsedPort) || parsedPort <= 0) return null;
			return { host, port: parsedPort, secret: secret || null };
		})
		.filter(Boolean);
}

export function proxyFor(index, proxies = parseProxies()) {
	if (!proxies.length) return null;
	return proxies[((index % proxies.length) + proxies.length) % proxies.length];
}

export function describeStorage(env = process.env) {
	const mode = storageMode(env);
	const mtproto = mtprotoConfig(env);
	return {
		mode,
		chat: STORAGE_CHAT_ID || null,
		proxies: parseProxies(env.MTPROXY_LIST).length,
		mtprotoReady: mtproto.ready,
		bot: Boolean((env.TELEGRAM_BOT_TOKEN || '').trim()) || Boolean(BOT_TOKEN)
	};
}
