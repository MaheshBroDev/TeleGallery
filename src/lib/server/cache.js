import fs from 'node:fs';
import path from 'node:path';
import { CACHE_DIR, CACHE_MAX_BYTES, CACHE_TTL_MS } from './config.js';

/**
 * The download cache is deliberately separate from BLOB_DIR: BLOB_DIR holds the
 * only copy of local-storage uploads, while CACHE_DIR can be evicted at any time.
 */
const active = new Set();
let lastSweep = 0;

export function cachePath(fileId, idx) {
	const dir = path.join(CACHE_DIR, fileId);
	fs.mkdirSync(dir, { recursive: true });
	return path.join(dir, `${idx}.part`);
}

/** Keep a path while a response is reading it; the sweep skips held paths. */
export function hold(cacheFile) {
	active.add(cacheFile);
}

export function release(cacheFile) {
	active.delete(cacheFile);
}

function walk(dir, out = []) {
	let entries;
	try {
		entries = fs.readdirSync(dir, { withFileTypes: true });
	} catch {
		return out;
	}
	for (const entry of entries) {
		const full = path.join(dir, entry.name);
		if (entry.isDirectory()) walk(full, out);
		else if (entry.isFile()) {
			try {
				const stat = fs.statSync(full);
				out.push({ path: full, size: stat.size, mtime: stat.mtimeMs });
			} catch {
				/* the file vanished under us */
			}
		}
	}
	return out;
}

function removeEmptyDirs(dir) {
	let entries;
	try {
		entries = fs.readdirSync(dir, { withFileTypes: true });
	} catch {
		return;
	}
	for (const entry of entries) {
		if (!entry.isDirectory()) continue;
		const full = path.join(dir, entry.name);
		removeEmptyDirs(full);
		try {
			if (!fs.readdirSync(full).length) fs.rmdirSync(full);
		} catch {
			/* raced with another writer */
		}
	}
}

/**
 * Evict cached parts when the cache is over its byte cap or a part is older than
 * its TTL. A part held by an in-flight response is never removed. Sweeps are
 * throttled to once a minute unless forced, so a download cannot turn into a
 * directory walk per chunk.
 */
export function sweepCache({ force = false, now = Date.now() } = {}) {
	if (!force && now - lastSweep < 60_000) return { evicted: 0, bytes: null };
	lastSweep = now;

	const entries = walk(CACHE_DIR);
	let total = entries.reduce((sum, entry) => sum + entry.size, 0);
	let evicted = 0;
	for (const entry of entries.filter((entry) => !active.has(entry.path)).sort((a, b) => a.mtime - b.mtime)) {
		const overCap = total > CACHE_MAX_BYTES;
		const tooOld = now - entry.mtime > CACHE_TTL_MS;
		if (!overCap && !tooOld) continue;
		try {
			fs.unlinkSync(entry.path);
			total -= entry.size;
			evicted += 1;
		} catch {
			/* someone else removed it */
		}
	}
	removeEmptyDirs(CACHE_DIR);
	return { evicted, bytes: total };
}

export function cacheUsage() {
	const entries = walk(CACHE_DIR);
	return {
		bytes: entries.reduce((sum, entry) => sum + entry.size, 0),
		entries: entries.length,
		maxBytes: CACHE_MAX_BYTES,
		ttlMs: CACHE_TTL_MS
	};
}
