import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'teledrive-download-'));
process.env.DATA_DIR = root;
process.env.TELEGRAM_BOT_TOKEN = '';
process.env.TELEGRAM_CHUNK_SIZE = '4';
process.env.CACHE_MAX_BYTES = '1024';

const { db } = await import('../src/lib/server/db.js');
const files = await import('../src/lib/server/files.js');
const { streamFile } = await import('../src/lib/server/download.js');
const { CACHE_DIR } = await import('../src/lib/server/config.js');
const { sweepCache, hold, release, cacheUsage } = await import('../src/lib/server/cache.js');

let counter = 0;
function makeUser() {
	const now = new Date().toISOString();
	const id = Number(
		db
			.prepare('INSERT INTO users(tg_id,first_name,created_at) VALUES (?,?,?)')
			.run(`download-${Date.now()}-${counter++}`, 'Download', now).lastInsertRowid
	);
	return { id, tgId: `chat-${id}` };
}

function makeLocalFile(user, { name = 'bytes.bin', first = 'abcd', second = 'efgh' } = {}) {
	const created = files.initUpload(user.id, {
		parentId: null,
		name,
		size: first.length + second.length,
		mime: 'application/octet-stream',
		totalParts: 2
	});
	const p0 = files.blobPath({ idx: 0 }, created.id);
	const p1 = files.blobPath({ idx: 1 }, created.id);
	fs.writeFileSync(p0, first);
	fs.writeFileSync(p1, second);
	files.addPart(created.id, 0, { size: first.length, blobPath: p0 });
	files.addPart(created.id, 1, { size: second.length, blobPath: p1 });
	files.completeUpload(created.id);
	return files.getFile(user.id, created.id);
}

function get(file, headers = {}) {
	return streamFile({ request: new Request('http://internal/file', { headers }) }, file);
}

test('a full download yields every byte and leaves content-length to chunked framing', async () => {
	const file = makeLocalFile(makeUser());
	const res = await get(file);
	assert.equal(res.status, 200);
	assert.equal(res.headers.get('content-length'), null);
	assert.equal(Buffer.from(await res.arrayBuffer()).toString(), 'abcdefgh');
});

test('a range download is byte exact and carries its own content-length', async () => {
	const file = makeLocalFile(makeUser());
	const res = await get(file, { range: 'bytes=2-5' });
	assert.equal(res.status, 206);
	assert.equal(res.headers.get('content-range'), 'bytes 2-5/8');
	assert.equal(res.headers.get('content-length'), '4');
	assert.equal(Buffer.from(await res.arrayBuffer()).toString(), 'cdef');
});

test('HEAD promises the right length without a body', async () => {
	const file = makeLocalFile(makeUser());
	const res = await streamFile({ request: new Request('http://internal/file', { method: 'HEAD' }) }, file);
	assert.equal(res.status, 200);
	assert.equal(res.headers.get('content-length'), '8');
	assert.equal(res.body, null);
});

test('an unsatisfiable range is 416', async () => {
	const file = makeLocalFile(makeUser());
	const res = await get(file, { range: 'bytes=99-' });
	assert.equal(res.status, 416);
	assert.equal(res.headers.get('content-range'), 'bytes */8');
});

test('a part with no source fails before the body instead of ending short', async () => {
	const user = makeUser();
	const created = files.initUpload(user.id, {
		parentId: null,
		name: 'broken.bin',
		size: 4,
		mime: 'application/octet-stream',
		totalParts: 1
	});
	files.addPart(created.id, 0, { size: 4 });
	files.completeUpload(created.id);
	const res = await get(files.getFile(user.id, created.id));
	assert.equal(res.status, 502);
	assert.match((await res.json()).error, /unavailable/);
});

test('the cache evicts the oldest part and never a held one', async () => {
	const old = path.join(CACHE_DIR, 'old', '0.part');
	const held = path.join(CACHE_DIR, 'held', '0.part');
	fs.mkdirSync(path.dirname(old), { recursive: true });
	fs.mkdirSync(path.dirname(held), { recursive: true });
	fs.writeFileSync(old, Buffer.alloc(800, 1));
	fs.writeFileSync(held, Buffer.alloc(800, 2));
	const past = new Date(Date.now() - 60_000);
	fs.utimesSync(old, past, past);

	hold(held);
	const result = sweepCache({ force: true });
	assert.equal(fs.existsSync(old), false);
	assert.equal(fs.existsSync(held), true);
	assert.equal(result.evicted, 1);
	assert.ok(cacheUsage().bytes <= 1024);
	release(held);
});

test('a blob path outside BLOB_DIR is not served', async () => {
	const user = makeUser();
	const outside = path.join(os.tmpdir(), `outside-${Date.now()}.part`);
	fs.writeFileSync(outside, 'nope');
	const created = files.initUpload(user.id, {
		parentId: null,
		name: 'outside.bin',
		size: 4,
		mime: 'application/octet-stream',
		totalParts: 1
	});
	files.addPart(created.id, 0, { size: 4, blobPath: outside });
	files.completeUpload(created.id);
	const res = await get(files.getFile(user.id, created.id));
	assert.equal(res.status, 502);
	fs.rmSync(outside, { force: true });
});
