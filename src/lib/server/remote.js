import fs from 'node:fs';
import path from 'node:path';
import dns from 'node:dns/promises';
import net from 'node:net';
import crypto from 'node:crypto';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { UPLOAD_DIR, MAX_FILE_SIZE } from './config.js';
import { storeBytes } from './apiUpload.js';
import { record } from './audit.js';

const REDIRECTS = new Set([301, 302, 303, 307, 308]);

export function parseRemoteUrl(input) {
	const trimmed = String(input || '').trim();
	if (!trimmed) throw new Error('Send a URL to fetch.');
	if (trimmed.length > 2048) throw new Error('That URL is too long.');
	let url;
	try {
		url = new URL(trimmed);
	} catch {
		throw new Error('That is not a valid URL.');
	}
	if (url.protocol !== 'http:' && url.protocol !== 'https:') {
		throw new Error('Only http and https URLs are supported.');
	}
	if (url.username || url.password) {
		throw new Error('URLs with usernames or passwords are not supported.');
	}
	if (!url.hostname) throw new Error('That URL has no host.');
	return url;
}

function ipv4Parts(ip) {
	const parts = ip.split('.').map(Number);
	if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return null;
	return parts;
}

function ipv4Blocked([a, b, c]) {
	return (
		a === 0 ||
		a === 10 ||
		a === 127 ||
		(a === 100 && b >= 64 && b <= 127) ||
		(a === 169 && b === 254) ||
		(a === 172 && b >= 16 && b <= 31) ||
		(a === 192 && b === 0 && (c === 0 || c === 2)) ||
		(a === 192 && b === 168) ||
		(a === 198 && (b === 18 || b === 19)) ||
		(a === 198 && b === 51 && c === 100) ||
		(a === 203 && b === 0 && c === 113) ||
		a >= 224
	);
}

function ipv6Parts(ip) {
	let s = ip.toLowerCase();
	if (s.startsWith('[') && s.endsWith(']')) s = s.slice(1, -1);
	const zone = s.indexOf('%');
	if (zone >= 0) s = s.slice(0, zone);
	if (s.includes('.')) {
		const idx = s.lastIndexOf(':');
		if (idx < 0) return null;
		const v4 = ipv4Parts(s.slice(idx + 1));
		if (!v4) return null;
		s = `${s.slice(0, idx + 1)}${((v4[0] << 8) | v4[1]).toString(16)}:${((v4[2] << 8) | v4[3]).toString(16)}`;
	}
	const halves = s.split('::');
	if (halves.length > 2) return null;
	const left = halves[0] ? halves[0].split(':') : [];
	const right = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
	let parts;
	if (halves.length === 2) {
		const fill = 8 - left.length - right.length;
		if (fill < 0) return null;
		parts = [...left, ...Array(fill).fill('0'), ...right];
	} else {
		if (left.length !== 8) return null;
		parts = left;
	}
	const nums = parts.map((part) => parseInt(part, 16));
	if (nums.length !== 8 || nums.some((n) => Number.isNaN(n) || n < 0 || n > 0xffff)) return null;
	return nums;
}

function ipv6Blocked(h) {
	const [a, b, c, d, e, f, g, last] = h;
	if (h.every((x) => x === 0)) return true; // ::
	if (h.slice(0, 7).every((x) => x === 0) && h[7] === 1) return true; // ::1
	if (h.slice(0, 5).every((x) => x === 0)) {
		if (f === 0xffff) {
			const v4 = [(g >> 8) & 255, g & 255, (last >> 8) & 255, last & 255];
			return ipv4Blocked(v4);
		}
		return true; // IPv4-compatible and other ::/96 forms
	}
	if ((a & 0xfe00) === 0xfc00) return true; // fc00::/7 unique local
	if ((a & 0xffc0) === 0xfe80) return true; // fe80::/10 link local
	if ((a & 0xffc0) === 0xfec0) return true; // fec0::/10 site local
	if ((a & 0xff00) === 0xff00) return true; // multicast
	if (a === 0x2001 && b === 0x0db8) return true; // documentation
	if (a === 0x0064 && b === 0xff9b && h.slice(2, 6).every((x) => x === 0)) {
		const v4 = [(g >> 8) & 255, g & 255, (last >> 8) & 255, last & 255];
		return ipv4Blocked(v4);
	}
	return false;
}

export function isBlockedAddress(address) {
	const clean = String(address || '').trim();
	const family = net.isIP(clean);
	if (family === 4) {
		const parts = ipv4Parts(clean);
		return !parts || ipv4Blocked(parts);
	}
	if (family === 6) {
		const parts = ipv6Parts(clean);
		return !parts || ipv6Blocked(parts);
	}
	return false;
}

export async function validateRemoteUrl(input, { lookup = dns.lookup } = {}) {
	const url = parseRemoteUrl(input);
	const host = url.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '').toLowerCase();
	if (host === 'localhost' || host.endsWith('.localhost')) {
		throw new Error('Local addresses are not allowed for remote upload.');
	}
	if (net.isIP(host)) {
		if (isBlockedAddress(host)) throw new Error('Local and private network addresses are not allowed for remote upload.');
		return url;
	}
	let addresses;
	try {
		addresses = await lookup(host, { all: true, verbatim: true });
	} catch {
		throw new Error('Could not find that host.');
	}
	const list = Array.isArray(addresses) ? addresses : [addresses];
	if (!list.length) throw new Error('Could not find that host.');
	for (const entry of list) {
		const address = typeof entry === 'string' ? entry : entry.address;
		if (isBlockedAddress(address)) {
			throw new Error('Local and private network addresses are not allowed for remote upload.');
		}
	}
	return url;
}

export async function fetchRemote(input, { validate = validateRemoteUrl, fetchImpl = fetch, signal } = {}) {
	let url = await validate(input);
	for (let hop = 0; hop < 6; hop++) {
		const response = await fetchImpl(url.href, {
			method: 'GET',
			redirect: 'manual',
			signal: signal || AbortSignal.timeout(10 * 60 * 1000),
			headers: { accept: '*/*', 'user-agent': 'TeleDrive/1.1' }
		});
		if (REDIRECTS.has(response.status)) {
			const location = response.headers.get('location');
			await response.body?.cancel().catch(() => {});
			if (!location) throw new Error('That URL redirected without a location.');
			url = await validate(new URL(location, url).href);
			continue;
		}
		if (!response.ok) {
			await response.body?.cancel().catch(() => {});
			throw new Error(`The remote server answered ${response.status}.`);
		}
		return { response, url };
	}
	throw new Error('That URL redirected too many times.');
}

export function sanitizeRemoteName(value) {
	let name = String(value || '').replace(/\\/g, '/').split('/').pop() || '';
	name = name.replace(/[\u0000-\u001f]/g, '').trim();
	return name || null;
}

function filenameFromDisposition(header) {
	if (!header) return null;
	const star = /filename\*\s*=\s*([^;]+)/i.exec(header);
	if (star) {
		let value = star[1].trim().replace(/^"|"$/g, '');
		const sep = value.indexOf("''");
		if (sep >= 0) value = value.slice(sep + 2);
		try {
			value = decodeURIComponent(value);
		} catch {
			/* keep the raw value */
		}
		const clean = sanitizeRemoteName(value);
		if (clean) return clean;
	}
	const plain = /filename\s*=\s*"((?:[^"\\]|\\.)*)"|filename\s*=\s*([^;\s]+)/i.exec(header);
	if (plain) {
		const value = (plain[1] ?? plain[2] ?? '').replace(/\\(["\\])/g, '$1');
		return sanitizeRemoteName(value) || null;
	}
	return null;
}

function nameFromUrl(url) {
	const raw = url.pathname.split('/').filter(Boolean).pop();
	if (!raw) return 'remote-file';
	try {
		return sanitizeRemoteName(decodeURIComponent(raw)) || 'remote-file';
	} catch {
		return sanitizeRemoteName(raw) || 'remote-file';
	}
}

function mimeFromResponse(response) {
	const type = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
	if (/^[a-z0-9.+-]+\/[a-z0-9.+-]+$/.test(type)) return type;
	return 'application/octet-stream';
}

export async function remoteUploadFromUrl({
	userId,
	url,
	parentId = null,
	name = null,
	onProgress = null,
	validate = validateRemoteUrl,
	fetchImpl = fetch
} = {}) {
	const { response, url: finalUrl } = await fetchRemote(url, { validate, fetchImpl });
	const declared = Number(response.headers.get('content-length')) || 0;
	if (declared > MAX_FILE_SIZE) {
		await response.body?.cancel().catch(() => {});
		throw new Error('That file is larger than the server allows.');
	}
	const fileName =
		(name && sanitizeRemoteName(name)) ||
		filenameFromDisposition(response.headers.get('content-disposition')) ||
		nameFromUrl(finalUrl);
	const mime = mimeFromResponse(response);
	const tempPath = path.join(
		UPLOAD_DIR,
		`remote-${crypto.randomBytes(12).toString('hex')}.tmp`
	);
	fs.mkdirSync(UPLOAD_DIR, { recursive: true });

	let bytes = 0;
	const meter = new Transform({
		transform(chunk, _encoding, callback) {
			bytes += chunk.length;
			if (bytes > MAX_FILE_SIZE) return callback(new Error('That file is larger than the server allows.'));
			callback(null, chunk);
		}
	});

	try {
		if (!response.body) throw new Error('The remote server sent an empty response.');
		await pipeline(Readable.fromWeb(response.body), meter, fs.createWriteStream(tempPath));
		if (!bytes) throw new Error('That URL returned an empty file.');
		const blob = await fs.openAsBlob(tempPath);
		const stored = await storeBytes({ id: userId }, blob, {
			parentId,
			name: fileName,
			mime,
			onPart: async (part) => {
				if (onProgress) await onProgress({ ...part, size: bytes });
			}
		});
		if (stored.error) throw new Error(stored.error);
		record({
			userId,
			action: 'upload',
			targetId: stored.file.id,
			targetName: stored.file.name,
			detail: `from ${finalUrl.href}`
		});
		return { file: stored.file };
	} catch (err) {
		const message = String(err?.message || err);
		if (/^That (file is larger|URL returned an empty)/.test(message)) throw err;
		throw new Error(`Could not download that URL: ${message}`);
	} finally {
		await fs.promises.rm(tempPath, { force: true }).catch(() => {});
	}
}
