import { CHUNK_SIZE } from './config.js';
import { initUpload } from './files.js';
import { receiveChunk, finalizeUpload } from './upload.js';

export function partsFor(size) {
	return Math.max(1, Math.ceil(Number(size) / CHUNK_SIZE));
}

export async function storeBytes(user, bytes, { parentId = null, name, mime } = {}) {
	const blob = bytes instanceof Blob ? bytes : new Blob([bytes]);
	const total = blob.size;
	if (!total) return { error: 'That file is empty', status: 400 };
	const { id } = initUpload(user.id, {
		parentId,
		name,
		size: total,
		mime: mime || blob.type || 'application/octet-stream',
		totalParts: partsFor(total)
	});
	const context = { locals: { user } };
	for (let index = 0; index < partsFor(total); index++) {
		const slice = blob.slice(index * CHUNK_SIZE, Math.min(total, (index + 1) * CHUNK_SIZE));
		const request = new Request('http://internal/part', { method: 'POST', body: slice });
		const part = await receiveChunk({ ...context, request }, { fileId: id, index });
		if (part.error) return { error: part.error, status: part.status };
	}
	const done = await finalizeUpload(context, id);
	if (done.error) return { error: done.error, status: done.status };
	return { file: done.file };
}
