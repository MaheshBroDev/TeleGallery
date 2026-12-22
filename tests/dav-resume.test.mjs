import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'teledrive-dav-'));
process.env.TELEGRAM_BOT_TOKEN = '';
process.env.TELEGRAM_CHUNK_SIZE = '4';
process.env.MAX_FILE_SIZE = '16';

const { db } = await import('../src/lib/server/db.js');
const auth = await import('../src/lib/server/auth.js');
const tokens = await import('../src/lib/server/tokens.js');
const files = await import('../src/lib/server/files.js');
const dav = await import('../src/routes/dav/[...path]/+server.js');

let counter = 0;
function makeUser() {
	const id = auth.upsertUser({
		tgId: `tg:dav:${Date.now()}:${counter++}`,
		username: 'davuser',
		firstName: 'Dav'
	});
	return { id, token: tokens.createToken(id, 'dav-test').token };
}

function davEvent(method, pathname, { token, body, headers = {} }) {
	const encoded = Buffer.from(`user:${token}`).toString('base64');
	const request = new Request(`http://local/dav/${pathname}`, {
		method,
		headers: { authorization: `Basic ${encoded}`, ...headers },
		body
	});
	return { request, params: { path: pathname }, locals: {}, url: new URL(request.url) };
}

function combinedBytes(fileId) {
	const parts = files.partsOf(fileId).sort((a, b) => a.idx - b.idx);
	return new Uint8Array(Buffer.concat(parts.map((part) => fs.readFileSync(part.blob_path))));
}

test('WebDAV PUT streams a large file into chunks without a Content-Range', async () => {
	const user = makeUser();
	const data = Uint8Array.from({ length: 10 }, (_, i) => i);
	const response = await dav.PUT(
		davEvent('PUT', 'one.bin', {
			token: user.token,
			body: data,
			headers: { 'content-type': 'application/octet-stream' }
		})
	);
	assert.equal(response.status, 201);
	const row = files.listFolder(user.id, null).find((item) => item.name === 'one.bin');
	assert.ok(row);
	assert.equal(row.size, 10);
	assert.deepEqual(combinedBytes(row.id), data);
});

test('WebDAV partial PUT resumes from the received offset and publishes the exact file', async () => {
	const user = makeUser();
	const data = Uint8Array.from({ length: 10 }, (_, i) => i + 1);
	const first = await dav.PUT(
		davEvent('PUT', 'resume.bin', {
			token: user.token,
			headers: {
				'content-type': 'application/octet-stream',
				'content-range': 'bytes 0-4/10'
			},
			body: data.slice(0, 5)
		})
	);
	assert.equal(first.status, 308);
	assert.equal(first.headers.get('range'), 'bytes=0-4');
	assert.equal(first.headers.get('x-teledrive-received'), '5');
	assert.ok(first.headers.get('x-teledrive-upload-id'));

	const head = await dav.HEAD(davEvent('HEAD', 'resume.bin', { token: user.token }));
	assert.equal(head.status, 308);
	assert.equal(head.headers.get('range'), 'bytes=0-4');

	const gap = await dav.PUT(
		davEvent('PUT', 'resume.bin', {
			token: user.token,
			headers: {
				'content-type': 'application/octet-stream',
				'content-range': 'bytes 6-9/10'
			},
			body: data.slice(6)
		})
	);
	assert.equal(gap.status, 409);

	const second = await dav.PUT(
		davEvent('PUT', 'resume.bin', {
			token: user.token,
			headers: {
				'content-type': 'application/octet-stream',
				'content-range': 'bytes 5-9/10'
			},
			body: data.slice(5)
		})
	);
	assert.equal(second.status, 201);
	const row = files.listFolder(user.id, null).find((item) => item.name === 'resume.bin');
	assert.ok(row);
	assert.equal(row.size, 10);
	assert.deepEqual(combinedBytes(row.id), data);
	const staging = db.prepare('SELECT * FROM dav_uploads WHERE user_id = ?').all(user.id);
	assert.equal(staging.length, 0);
});

test('WebDAV replaces an existing file without keeping a numbered duplicate', async () => {
	const user = makeUser();
	const first = await dav.PUT(
		davEvent('PUT', 'replace.bin', {
			token: user.token,
			body: Uint8Array.from([1, 2, 3, 4]),
			headers: { 'content-type': 'application/octet-stream' }
		})
	);
	assert.equal(first.status, 201);
	const second = await dav.PUT(
		davEvent('PUT', 'replace.bin', {
			token: user.token,
			body: Uint8Array.from([1, 2, 3, 4, 5, 6, 7, 8]),
			headers: { 'content-type': 'application/octet-stream' }
		})
	);
	assert.equal(second.status, 204);
	const live = files.listFolder(user.id, null).filter((item) => !item.deletedAt);
	assert.equal(live.length, 1);
	assert.equal(live[0].name, 'replace.bin');
	assert.equal(live[0].size, 8);
});

test('WebDAV partial upload clears its staging on a fresh start and rejects oversized totals', async () => {
	const user = makeUser();
	const first = await dav.PUT(
		davEvent('PUT', 'fresh.bin', {
			token: user.token,
			headers: { 'content-range': 'bytes 0-3/8' },
			body: Uint8Array.from([1, 2, 3, 4])
		})
	);
	assert.equal(first.status, 308);
	const tooBig = await dav.PUT(
		davEvent('PUT', 'fresh.bin', {
			token: user.token,
			headers: { 'content-range': 'bytes 0-3/20' },
			body: Uint8Array.from([1, 2, 3, 4])
		})
	);
	assert.equal(tooBig.status, 413);
	const replacement = Uint8Array.from([9, 8, 7, 6, 5, 4, 3, 2]);
	const restart = await dav.PUT(
		davEvent('PUT', 'fresh.bin', {
			token: user.token,
			headers: { 'content-range': 'bytes 0-7/8' },
			body: replacement
		})
	);
	assert.equal(restart.status, 201);
	const row = files.listFolder(user.id, null).find((item) => item.name === 'fresh.bin');
	assert.deepEqual(combinedBytes(row.id), replacement);
});
