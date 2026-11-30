import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'teledrive-resume-'));
process.env.DATA_DIR = root;
process.env.TELEGRAM_BOT_TOKEN = '';
process.env.TELEGRAM_CHUNK_SIZE = '4';

const { db } = await import('../src/lib/server/db.js');
const files = await import('../src/lib/server/files.js');
const upload = await import('../src/lib/server/upload.js');

let counter = 0;
function makeUser() {
	const now = new Date().toISOString();
	const id = Number(
		db
			.prepare('INSERT INTO users(tg_id,first_name,created_at) VALUES (?,?,?)')
			.run(`resume-${Date.now()}-${counter++}`, 'Resume', now).lastInsertRowid
	);
	return { id, tgId: `chat-${id}` };
}

function makeUpload(user, { name = 'resume.bin', size = 8 } = {}) {
	return files.initUpload(user.id, {
		parentId: null,
		name,
		size,
		mime: 'application/octet-stream',
		totalParts: Math.ceil(size / 4)
	});
}

function chunk(user, fileId, index, byte = 1, size = 4) {
	const request = new Request('http://internal/part', {
		method: 'POST',
		body: new Uint8Array(size).fill(byte)
	});
	return upload.receiveChunk({ locals: { user }, request }, { fileId, index });
}

test('status lists the parts a reloaded tab already has', async () => {
	const user = makeUser();
	const created = makeUpload(user);
	assert.equal((await chunk(user, created.id, 0)).ok, true);
	assert.equal((await chunk(user, created.id, 1)).ok, true);
	const status = files.uploadStatus(user.id, created.id);
	assert.equal(status.totalParts, 2);
	assert.deepEqual(
		status.parts.map((part) => part.index),
		[0, 1]
	);
});

test('re-sending part 0 keeps the later parts', async () => {
	const user = makeUser();
	const created = makeUpload(user);
	await chunk(user, created.id, 0, 1);
	await chunk(user, created.id, 1, 2);
	await chunk(user, created.id, 0, 3);
	const parts = files.partsOf(created.id);
	assert.equal(parts.length, 2);
	assert.equal(parts.find((part) => part.idx === 0).size, 4);
	assert.equal(parts.find((part) => part.idx === 1).size, 4);
});

test('finish refuses a missing part and an out-of-range part', async () => {
	const user = makeUser();
	const created = makeUpload(user);
	await chunk(user, created.id, 0);
	const early = await upload.finalizeUpload({ locals: { user } }, created.id);
	assert.equal(early.status, 409);
	const bad = await chunk(user, created.id, 2);
	assert.equal(bad.status, 400);
});

test('finish accepts exactly one part per index and publishes the file', async () => {
	const user = makeUser();
	const created = makeUpload(user);
	await chunk(user, created.id, 0);
	await chunk(user, created.id, 1);
	const done = await upload.finalizeUpload({ locals: { user } }, created.id);
	assert.equal(done.ok, true);
	assert.equal(done.file.size, 8);
	assert.equal(done.file.storage, 'local');
	assert.equal(files.listFolder(user.id, null).length, 1);
});

test('a pending upload is listed with the number of parts already here', async () => {
	const user = makeUser();
	const created = makeUpload(user);
	await chunk(user, created.id, 0);
	const pending = files.listPending(user.id);
	assert.equal(pending.length, 1);
	assert.equal(pending[0].id, created.id);
	assert.equal(pending[0].received, 1);
	assert.equal(pending[0].totalParts, 2);
});

test('purge keeps the row when Telegram refuses and removes it when it succeeds', async () => {
	const user = makeUser();
	const created = makeUpload(user, { name: 'tg.bin', size: 4 });
	files.addPart(created.id, 0, { size: 4, tgChatId: '-100', tgMessageId: 7 });
	files.completeUpload(created.id);

	const refused = await files.purgeFile(user.id, created.id, { remove: async () => false });
	assert.equal(refused.purged, false);
	assert.equal(Boolean(files.getFile(user.id, created.id)), true);

	const removed = await files.purgeFile(user.id, created.id, { remove: async () => true });
	assert.equal(removed.purged, true);
	assert.equal(files.getFile(user.id, created.id), null);
});
