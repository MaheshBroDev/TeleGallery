import { mtprotoConfig } from '../storage.js';

export const FILTERS = ['all', 'image', 'video', 'audio', 'document', 'archive'];

export function normalizeFilter(value) {
	const filter = String(value || 'all').toLowerCase();
	return FILTERS.includes(filter) ? filter : 'all';
}

export function normalizeOrder(value) {
	return String(value || 'desc').toLowerCase() === 'asc' ? 'asc' : 'desc';
}

export function providerName(env = process.env) {
	const forced = String(env.TG_PROVIDER || '').toLowerCase();
	if (forced === 'simulated' || forced === 'gramjs') return forced;
	return mtprotoConfig(env).ready ? 'gramjs' : 'simulated';
}

/**
 * Both providers export the same functions, so every route and screen is written once:
 *   startLogin({ phone })                  -> { step, state, hint? }
 *   submitCode({ state, code })            -> { step, state, session?, profile? }
 *   submitPassword({ state, password })    -> { step, state, session?, profile? }
 *   listChats({ session, onProgress })     -> [{ chatId, title, kind, username, about, unavailable, unavailableReason, lastMessageAt }]
 *   listMedia({ session, chatId, filter, order, offsetId, limit }) -> { items, nextCursor, total }
 *   download({ session, chatId, messageId }) -> { body, mime, name }
 */
export async function getProvider(env = process.env) {
	const name = providerName(env);
	return getProviderByName(name);
}

export async function getProviderByName(name) {
	const adapter = name === 'gramjs' ? await import('./gramjs.js') : await import('./simulated.js');
	return { name: name === 'gramjs' ? 'gramjs' : 'simulated', ...adapter };
}

export function kindOf(mime = '', name = '') {
	const type = String(mime).toLowerCase();
	const ext = String(name).toLowerCase().split('.').pop();
	if (type.startsWith('image/')) return 'image';
	if (type.startsWith('video/')) return 'video';
	if (type.startsWith('audio/')) return 'audio';
	if (/(zip|rar|7z|tar|gzip|x-bzip|x-xz|compressed)/.test(type)) return 'archive';
	if (['zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'xz'].includes(ext)) return 'archive';
	return 'document';
}
