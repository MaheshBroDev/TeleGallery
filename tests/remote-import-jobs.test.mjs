import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'teledrive-remote-import-'));
process.env.TELEGRAM_BOT_TOKEN = '';
process.env.TELEGRAM_CHUNK_SIZE = '4';
process.env.MAX_FILE_SIZE = '16';

const { db } = await import('../src/lib/server/db.js');
const auth = await import('../src/lib/server/auth.js');
const tokens = await import('../src/lib/server/tokens.js');
const files = await import('../src/lib/server/files.js');
const remote = await import('../src/lib/server/remote.js');
const jobs = await import('../src/lib/server/importJobs.js');
const importsRoute = await import('../src/routes/api/v1/imports/+server.js');
const importDetailRoute = await import('../src/routes/api/v1/imports/[id]/+server.js');

let counter = 0;
function makeUser() {
	const id = auth.upsertUser({
		tgId: `tg:remote:${Date.now()}:${counter++}`,
		username: 'remoteuser',
		firstName: 'Remote'
	});
	const token = tokens.createToken(id, 'remote-test').token;
	return { id, token };
}

function event(method, pathname, { token, body, params = {} } = {}) {
	const headers = {};
	if (token) headers.authorization = `Bearer ${token}`;
	let payload;
	if (body !== undefined) {
		headers['content-type'] = 'application/json';
		payload = JSON.stringify(body);
	}
	const request = new Request(`http://local${pathname}`, { method, headers, body: payload });
	return { request, params, locals: {}, url: new URL(request.url), getClientAddress: () => '127.0.0.1' };
}

test('URL validation rejects private and local destinations', async () => {
	const blocked = [
		'ftp://example.com/a',
		'file:///etc/passwd',
		'http://user:pass@example.com/a',
		'http://127.0.0.1/a',
		'http://10.0.0.5/a',
		'http://192.168.1.1/a',
		'http://169.254.169.254/a',
		'http://[::1]/a',
		'http://[fc00::1]/a',
		'https://localhost/a'
	];
	for (const value of blocked) {
		await assert.rejects(() => remote.validateRemoteUrl(value), `should reject ${value}`);
	}
	const fakeLookup = async () => [{ address: '10.0.1.5', family: 4 }];
	await assert.rejects(() => remote.validateRemoteUrl('https://internal.example/a', { lookup: fakeLookup }));
	const publicLookup = async () => [{ address: '93.184.216.34', family: 4 }];
	const ok = await remote.validateRemoteUrl('https://example.com/a', { lookup: publicLookup });
	assert.equal(ok.hostname, 'example.com');
});

test('remote URL upload streams into chunks with progress and preserves the name', async () => {
	const user = makeUser();
	const bytes = Uint8Array.from({ length: 10 }, (_, i) => i + 1);
	const progress = [];
	const result = await remote.remoteUploadFromUrl({
		userId: user.id,
		url: 'https://files.example/download/path',
		validate: async (url) => new URL(url),
		fetchImpl: async () =>
			new Response(new Blob([bytes]), {
				status: 200,
				headers: {
					'content-type': 'application/octet-stream',
					'content-disposition': 'attachment; filename="drop.bin"'
				}
			}),
		onProgress: (part) => progress.push(part)
	});
	assert.equal(result.file.name, 'drop.bin');
	assert.equal(result.file.size, 10);
	assert.deepEqual(progress.map((p) => p.receivedParts), [1, 2, 3]);
	const parts = files.partsOf(result.file.id);
	assert.deepEqual(parts.map((p) => p.size), [4, 4, 2]);
	const combined = Buffer.concat(parts.map((part) => fs.readFileSync(part.blob_path)));
	assert.deepEqual(new Uint8Array(combined), bytes);
});

test('remote URL upload rejects empty and oversized bodies', async () => {
	const user = makeUser();
	const validate = async (url) => new URL(url);
	const fetchOf = (bytes) => async () =>
		new Response(new Blob([bytes]), { status: 200, headers: { 'content-type': 'application/octet-stream' } });
	await assert.rejects(
		() =>
			remote.remoteUploadFromUrl({
				userId: user.id,
				url: 'https://files.example/empty.bin',
				validate,
				fetchImpl: fetchOf([])
			}),
		/empty/
	);
	await assert.rejects(
		() =>
			remote.remoteUploadFromUrl({
				userId: user.id,
				url: 'https://files.example/big.bin',
				validate,
				fetchImpl: fetchOf(new Uint8Array(20))
			}),
		/larger than the server allows/
	);
});

test('background jobs track URL progress and terminal errors', async () => {
	const user = makeUser();
	const job = jobs.createImportJob({
		userId: user.id,
		kind: 'url',
		source: 'https://files.example/a.bin',
		parentId: null,
		name: null
	});
	assert.equal(job.status, 'queued');
	const done = await jobs.processImportJob(job.id, {
		remoteUploadFromUrl: async ({ onProgress }) => {
			await onProgress({ size: 8, totalParts: 2, receivedParts: 1 });
			return { file: { id: 'file-remote', size: 8, name: 'a.bin' } };
		}
	});
	assert.equal(done.status, 'done');
	assert.equal(done.fileId, 'file-remote');
	assert.equal(done.totalParts, 2);
	assert.equal(done.receivedParts, 2);

	const broken = jobs.createImportJob({
		userId: user.id,
		kind: 'url',
		source: 'https://files.example/blocked.bin'
	});
	const failed = await jobs.processImportJob(broken.id, {
		remoteUploadFromUrl: async () => {
			throw new Error('Local addresses are not allowed');
		}
	});
	assert.equal(failed.status, 'error');
	assert.match(failed.error, /Local addresses/);
});

test('Telegram-link jobs complete through the token API and stay user-scoped', async () => {
	const owner = makeUser();
	const other = makeUser();
	const job = jobs.createImportJob({
		userId: owner.id,
		kind: 'telegram',
		source: 'https://t.me/channel/42',
		chatId: '-100123'
	});
	const done = await jobs.processImportJob(job.id, {
		importFromLink: async ({ link, destination, copy }) => {
			assert.equal(link, 'https://t.me/channel/42');
			assert.equal(destination.chatId, '-100123');
			assert.equal(typeof copy, 'function');
			return { file: { id: 'file-import', size: 12, name: 'imported.bin' }, duplicate: false };
		}
	});
	assert.equal(done.status, 'done');
	assert.equal(done.fileId, 'file-import');

	const own = await importDetailRoute.GET(
		event('GET', `/api/v1/imports/${job.id}`, { token: owner.token, params: { id: job.id } })
	);
	assert.equal(own.status, 200);
	assert.equal((await own.json()).job.status, 'done');
	const foreign = await importDetailRoute.GET(
		event('GET', `/api/v1/imports/${job.id}`, { token: other.token, params: { id: job.id } })
	);
	assert.equal(foreign.status, 404);

	const unauthenticated = await importsRoute.GET(event('GET', '/api/v1/imports'));
	assert.equal(unauthenticated.status, 401);
	const bad = await importsRoute.POST(
		event('POST', '/api/v1/imports', { token: owner.token, body: { url: 'ftp://bad.example/a' } })
	);
	assert.equal(bad.status, 400);
});
