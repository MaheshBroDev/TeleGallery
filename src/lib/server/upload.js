import fs from 'node:fs';
import path from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import {
	CHUNK_SIZE,
	MAX_FILE_SIZE,
	STORAGE_CHAT_ID,
	UPLOAD_DIR
} from './config.js';
import { uploadChunk, deleteMessages } from './telegram.js';
import { storageMode } from './storage.js';
import { db, nowIso } from './db.js';
import { addPart, blobPath, completeUpload, initUpload, partsOf, purgeFile, toFile } from './files.js';

export const MAX_CHUNK_BYTES = CHUNK_SIZE;
export const MAX_BYTES = MAX_FILE_SIZE;

/** Copy a request body to disk without ever holding the chunk in memory. */
async function spoolBody(request, dest, limit) {
	if (!request.body) throw Object.assign(new Error('Empty chunk'), { status: 400 });
	let total = 0;
	let overflow = false;
	const meter = new Transform({
		transform(chunk, _encoding, done) {
			total += chunk.length;
			if (total > limit) {
				overflow = true;
				done();
			} else {
				done(null, chunk);
			}
		}
	});
	await pipeline(Readable.fromWeb(request.body), meter, fs.createWriteStream(dest));
	if (overflow) throw Object.assign(new Error('Chunk too large'), { status: 413 });
	return total;
}

/**
 * Receive a single chunk and persist it either into the user's Telegram chat or, when
 * Telegram is not configured, into local blob storage. The body is streamed to disk
 * first: 400 sessions uploading at once must not mean 400 open 45 MB buffers.
 */
export async function receiveChunk(event, { fileId, index }) {
	const user = event.locals.user;
	const row = db.prepare('SELECT * FROM files WHERE id = ? AND user_id = ?').get(fileId, user.id);
	if (!row) return { error: 'Upload target not found', status: 404 };
	if (row.storage !== 'pending') return { error: 'That upload is already finished', status: 409 };
	const totalParts = Math.max(1, Math.ceil((row.size || 0) / MAX_CHUNK_BYTES));
	if (!Number.isInteger(index) || index < 0 || index >= totalParts) {
		return { error: 'Invalid part', status: 400 };
	}

	const chatId = STORAGE_CHAT_ID || user.tgId;
	const mode = storageMode();
	if (mode === 'mtproto') {
		return { error: 'Per-account storage is not available yet', status: 503 };
	}
	const sendToTelegram = mode === 'telegram' && Boolean(chatId);
	const dest = sendToTelegram
		? path.join(UPLOAD_DIR, `${fileId}-${index}.tmp`)
		: blobPath({ idx: index }, fileId);

	let size;
	try {
		size = await spoolBody(event.request, dest, MAX_CHUNK_BYTES + 1024);
	} catch (err) {
		if (sendToTelegram) fs.rm(dest, { force: true }, () => {});
		return {
			error: err.status === 413 ? 'That part is too large' : 'The upload was interrupted',
			status: err.status || 400
		};
	}

	const expected = Math.min(MAX_CHUNK_BYTES, Math.max(0, (row.size || 0) - index * MAX_CHUNK_BYTES));
	if (!size || (row.size && size !== expected)) {
		if (sendToTelegram) fs.rm(dest, { force: true }, () => {});
		return {
			error: size ? `Part ${index} is ${size} bytes; expected ${expected}` : 'Empty chunk',
			status: 400
		};
	}

	let record;
	try {
		if (sendToTelegram) {
			const blob = await fs.openAsBlob(dest);
			const filename = `${row.id}-${String(index).padStart(4, '0')}-${row.name}`.slice(0, 120);
			const stored = await uploadChunk({ blob, filename, chatId });
			record = {
				size,
				tgChatId: stored.tgChatId,
				tgMessageId: stored.tgMessageId,
				tgFileId: stored.tgFileId,
				blobPath: null
			};
		} else {
			record = { size, tgChatId: null, tgMessageId: null, tgFileId: null, blobPath: dest };
		}
	} catch (err) {
		return { error: `Storage failed: ${err.message}`, status: 502 };
	} finally {
		if (sendToTelegram) fs.rm(dest, { force: true }, () => {});
	}

	addPart(fileId, index, record);
	db.prepare('UPDATE files SET updated_at = ? WHERE id = ?').run(nowIso(), fileId);
	return { ok: true, index, size: record.size };
}

export async function finalizeUpload(event, fileId) {
	const user = event.locals.user;
	const row = db.prepare('SELECT * FROM files WHERE id = ? AND user_id = ?').get(fileId, user.id);
	if (!row) return { error: 'Upload not found', status: 404 };
	if (row.storage !== 'pending') return { error: 'That upload is already finished', status: 409 };

	const parts = partsOf(fileId);
	const totalParts = Math.max(1, Math.ceil((row.size || 0) / MAX_CHUNK_BYTES));
	const indexes = new Set(parts.map((p) => p.idx));
	const complete =
		parts.length === totalParts &&
		indexes.size === totalParts &&
		[...indexes].every((idx) => Number.isInteger(idx) && idx >= 0 && idx < totalParts);
	if (!complete) {
		return { error: `That upload is incomplete: ${indexes.size} of ${totalParts} parts arrived`, status: 409 };
	}

	const total = parts.reduce((sum, p) => sum + p.size, 0);
	if (total > MAX_FILE_SIZE) {
		await purgeFile(user.id, fileId);
		return { error: 'That file is larger than this drive accepts', status: 413 };
	}
	if (row.size && total !== row.size) {
		return {
			error: `That upload is incomplete: ${total} of ${row.size} bytes arrived`,
			status: 409
		};
	}

	const storage = parts.every((p) => p.blob_path) ? 'local' : 'telegram';
	db.prepare('UPDATE files SET size = ?, storage = ?, updated_at = ? WHERE id = ?').run(
		total,
		storage,
		nowIso(),
		fileId
	);
	return { ok: true, file: toFile(db.prepare('SELECT * FROM files WHERE id = ?').get(fileId)) };
}

export { initUpload, purgeFile, deleteMessages };
