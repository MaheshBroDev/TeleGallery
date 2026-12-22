import { CHUNK_SIZE } from './config.js';
import { initUpload, listPending, uploadStatus } from './files.js';
import { receiveChunk, finalizeUpload } from './upload.js';

export function partsFor(size) {
	return Math.max(1, Math.ceil(Number(size) / CHUNK_SIZE));
}

export async function storeBytes(user, bytes, { parentId = null, name, mime, fingerprint = null, onPart = null } = {}) {
	const blob = bytes instanceof Blob ? bytes : new Blob([bytes]);
	const total = blob.size;
	if (!total) return { error: 'That file is empty', status: 400 };
	const { id } = initUpload(user.id, {
		parentId,
		name,
		size: total,
		mime: mime || blob.type || 'application/octet-stream',
		totalParts: partsFor(total),
		fingerprint
	});
	const context = { locals: { user } };
	for (let index = 0; index < partsFor(total); index++) {
		const slice = blob.slice(index * CHUNK_SIZE, Math.min(total, (index + 1) * CHUNK_SIZE));
		const request = new Request('http://internal/part', { method: 'POST', body: slice });
		const part = await receiveChunk({ ...context, request }, { fileId: id, index });
		if (part.error) return { error: part.error, status: part.status };
		if (onPart) await onPart({ index, totalParts: partsFor(total), receivedParts: index + 1, bytes: Math.min(total, (index + 1) * CHUNK_SIZE) });
	}
	const done = await finalizeUpload(context, id);
	if (done.error) return { error: done.error, status: done.status };
	return { file: done.file };
}

export function apiUploadShape(userId, fileId) {
	const s = uploadStatus(userId, fileId);
	if (!s) return null;
	const received = s.parts.map((part) => part.index).sort((a, b) => a - b);
	return {
		uploadId: s.fileId,
		name: s.name,
		size: s.size,
		mime: s.mime,
		parentId: s.parentId,
		partSize: s.chunkSize,
		parts: s.totalParts,
		received,
		fingerprint: s.fingerprint,
		put: `/api/v1/uploads/${s.fileId}/parts/{index}`,
		complete: `/api/v1/uploads/${s.fileId}/complete`,
		status: `/api/v1/uploads/${s.fileId}`,
		abort: `/api/v1/uploads/${s.fileId}`
	};
}

export function listApiUploads(userId) {
	return listPending(userId).map((row) => apiUploadShape(userId, row.id)).filter(Boolean);
}
