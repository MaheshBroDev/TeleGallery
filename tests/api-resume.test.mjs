import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'teledrive-api-resume-'));
process.env.TELEGRAM_BOT_TOKEN = '';
process.env.TELEGRAM_CHUNK_SIZE = '4';
process.env.MAX_FILE_SIZE = '16';

const { db } = await import('../src/lib/server/db.js');
const auth = await import('../src/lib/server/auth.js');
const tokens = await import('../src/lib/server/tokens.js');
const files = await import('../src/lib/server/files.js');
const uploadsRoute = await import('../src/routes/api/v1/uploads/+server.js');
const uploadRoute = await import('../src/routes/api/v1/uploads/[id]/+server.js');
const partRoute = await import('../src/routes/api/v1/uploads/[id]/parts/[index]/+server.js');
const completeRoute = await import('../src/routes/api/v1/uploads/[id]/complete/+server.js');

let counter = 0;
function makeUser() {
	const id = auth.upsertUser({
		tgId: `tg:api-resume:${Date.now()}:${counter++}`,
		username: 'apiresume',
		firstName: 'Api'
	});
	const token = tokens.createToken(id, 'resume-test').token;
	return { id, token };
}

function event(method, pathname, { token, body, params = {} } = {}) {
	const headers = {};
	if (token) headers.authorization = `Bearer ${token}`;
	let payload;
	if (body instanceof Uint8Array || Buffer.isBuffer(body)) {
		headers['content-type'] = 'application/octet-stream';
		payload = body;
	} else if (body !== undefined) {
		headers['content-type'] = 'application/json';
		payload = JSON.stringify(body);
	}
	const request = new Request(`http://local${pathname}`, { method, headers, body: payload });
	return { request, params, locals: {}, url: new URL(request.url), getClientAddress: () => '127.0.0.1' };
}

test('API upload exposes status, keeps the fingerprint, and resumes missing parts', async () => {
	const user = makeUser();
	const init = await uploadsRoute.POST(
		event('POST', '/api/v1/uploads', {
			token: user.token,
			body: { name: 'api.bin', size: 8, mime: 'application/octet-stream', fingerprint: 'fp-api' }
		})
	);
	assert.equal(init.status, 201);
	const started = await init.json();
	assert.equal(started.name, 'api.bin');
	assert.equal(started.partSize, 4);
	assert.equal(started.parts, 2);
	assert.deepEqual(started.received, []);
	assert.equal(started.fingerprint, 'fp-api');

	const list = await uploadsRoute.GET(event('GET', '/api/v1/uploads', { token: user.token }));
	const listed = await list.json();
	assert.equal(listed.uploads.length, 1);
	assert.equal(listed.uploads[0].uploadId, started.uploadId);
	assert.equal(listed.uploads[0].fingerprint, 'fp-api');

	const first = await partRoute.PUT(
		event('PUT', `/api/v1/uploads/${started.uploadId}/parts/0`, {
			token: user.token,
			params: { id: started.uploadId, index: '0' },
			body: Uint8Array.from([1, 1, 1, 1])
		})
	);
	assert.equal(first.status, 200);
	const status = await uploadRoute.GET(
		event('GET', `/api/v1/uploads/${started.uploadId}`, {
			token: user.token,
			params: { id: started.uploadId }
		})
	);
	const statusBody = await status.json();
	assert.deepEqual(statusBody.received, [0]);
	assert.equal(statusBody.fingerprint, 'fp-api');

	const second = await partRoute.PUT(
		event('PUT', `/api/v1/uploads/${started.uploadId}/parts/1`, {
			token: user.token,
			params: { id: started.uploadId, index: '1' },
			body: Uint8Array.from([2, 2, 2, 2])
		})
	);
	assert.equal(second.status, 200);

	const done = await completeRoute.POST(
		event('POST', `/api/v1/uploads/${started.uploadId}/complete`, {
			token: user.token,
			params: { id: started.uploadId }
		})
	);
	assert.equal(done.status, 200);
	const doneBody = await done.json();
	assert.equal(doneBody.file.size, 8);

	const after = await uploadRoute.GET(
		event('GET', `/api/v1/uploads/${started.uploadId}`, {
			token: user.token,
			params: { id: started.uploadId }
		})
	);
	assert.equal(after.status, 404);
});

test('an API upload can be aborted, and another user cannot see or touch it', async () => {
	const owner = makeUser();
	const other = makeUser();
	const init = await uploadsRoute.POST(
		event('POST', '/api/v1/uploads', {
			token: owner.token,
			body: { name: 'abort.bin', size: 8, fingerprint: 'fp-abort' }
		})
	);
	const started = await init.json();
	const foreignStatus = await uploadRoute.GET(
		event('GET', `/api/v1/uploads/${started.uploadId}`, {
			token: other.token,
			params: { id: started.uploadId }
		})
	);
	assert.equal(foreignStatus.status, 404);
	const foreignAbort = await uploadRoute.DELETE(
		event('DELETE', `/api/v1/uploads/${started.uploadId}`, {
			token: other.token,
			params: { id: started.uploadId }
		})
	);
	assert.equal(foreignAbort.status, 404);
	const foreignPart = await partRoute.PUT(
		event('PUT', `/api/v1/uploads/${started.uploadId}/parts/0`, {
			token: other.token,
			params: { id: started.uploadId, index: '0' },
			body: Uint8Array.from([9, 9, 9, 9])
		})
	);
	assert.notEqual(foreignPart.status, 200);

	const abort = await uploadRoute.DELETE(
		event('DELETE', `/api/v1/uploads/${started.uploadId}`, {
			token: owner.token,
			params: { id: started.uploadId }
		})
	);
	assert.equal(abort.status, 200);
	assert.equal((await abort.json()).aborted, true);
	assert.equal(files.pendingUpload(owner.id, started.uploadId), null);
});
