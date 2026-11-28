import fs from 'node:fs';
import path from 'node:path';
import { BLOB_DIR } from '../config.js';

export const THUMB_TTL_MS = 30 * 24 * 60 * 60 * 1000;

const safe = (value) => String(value).replace(/[^\w-]/g, '_');

export function thumbDir(userId) {
	return path.join(BLOB_DIR, 'thumbs', String(userId));
}

export function thumbPath(userId, chatId, messageId) {
	return path.join(thumbDir(userId), `${safe(chatId)}-${safe(messageId)}.jpg`);
}

export function freshThumb(file, now = Date.now()) {
	try {
		const stat = fs.statSync(file);
		if (!stat.isFile() || stat.size === 0) return null;
		if (now - stat.mtimeMs > THUMB_TTL_MS) return null;
		return stat;
	} catch {
		return null;
	}
}

export function writeThumb(file, bytes) {
	fs.mkdirSync(path.dirname(file), { recursive: true });
	const temp = `${file}.${process.pid}.${Date.now()}.tmp`;
	fs.writeFileSync(temp, bytes);
	fs.renameSync(temp, file);
}

export function sweepThumbs(now = Date.now()) {
	const root = path.join(BLOB_DIR, 'thumbs');
	let removed = 0;
	let scanned = 0;
	let users = [];
	try {
		users = fs.readdirSync(root);
	} catch {
		return { scanned, removed };
	}
	for (const user of users) {
		const dir = path.join(root, user);
		let files = [];
		try {
			files = fs.readdirSync(dir);
		} catch {
			continue;
		}
		for (const name of files) {
			if (!name.endsWith('.jpg')) continue;
			scanned++;
			const file = path.join(dir, name);
			if (freshThumb(file, now)) continue;
			try {
				fs.unlinkSync(file);
				removed++;
			} catch {
				/* the file went away between scan and delete */
			}
		}
	}
	return { scanned, removed };
}

let lastSweep = 0;

export function sweepSometimes(intervalMs = 60 * 60 * 1000, now = Date.now()) {
	if (now - lastSweep < intervalMs) return null;
	lastSweep = now;
	return sweepThumbs(now);
}
