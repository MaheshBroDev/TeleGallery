import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.DATA_DIR = new URL('../.tmp-test-data/storage', import.meta.url).pathname;
process.env.TELEGRAM_BOT_TOKEN = '';

const { storageMode, parseProxies, proxyFor, mtprotoConfig, describeStorage } = await import(
	'../src/lib/server/storage.js'
);

test('storage mode falls back to local without a bot token', () => {
	assert.equal(storageMode({}), 'local');
	assert.equal(storageMode({ TELEGRAM_BOT_TOKEN: '1:abc' }), 'telegram');
});

test('an explicit mode wins, and an unknown mode is ignored', () => {
	assert.equal(storageMode({ STORAGE_MODE: 'mtproto', TELEGRAM_BOT_TOKEN: '1:abc' }), 'mtproto');
	assert.equal(storageMode({ STORAGE_MODE: 'nonsense', TELEGRAM_BOT_TOKEN: '1:abc' }), 'telegram');
	assert.equal(storageMode({ STORAGE_MODE: 'LOCAL', TELEGRAM_BOT_TOKEN: '1:abc' }), 'local');
});

test('proxies parse host, port and secret and drop bad entries', () => {
	const proxies = parseProxies('mt1.example:443:ee11, bad-entry ,mt2.example:8443');
	assert.equal(proxies.length, 2);
	assert.deepEqual(proxies[0], { host: 'mt1.example', port: 443, secret: 'ee11' });
	assert.deepEqual(proxies[1], { host: 'mt2.example', port: 8443, secret: null });
	assert.deepEqual(parseProxies(''), []);
});

test('proxy rotation is stable and wraps both ways', () => {
	const proxies = parseProxies('a:1:s1,b:2:s2');
	assert.equal(proxyFor(0, proxies).host, 'a');
	assert.equal(proxyFor(3, proxies).host, 'b');
	assert.equal(proxyFor(-1, proxies).host, 'b');
	assert.equal(proxyFor(0, []), null);
});

test('mtproto reports exactly which credentials are missing', () => {
	assert.deepEqual(mtprotoConfig({}).missing, ['MT_API_ID', 'MT_API_HASH']);
	assert.deepEqual(mtprotoConfig({ MT_API_ID: '123' }).missing, ['MT_API_HASH']);
	assert.equal(mtprotoConfig({ MT_API_ID: '123', MT_API_HASH: 'abc' }).ready, true);
});

test('describeStorage counts proxies without leaking their secrets', () => {
	const described = describeStorage({ STORAGE_MODE: 'telegram', MTPROXY_LIST: 'h:1:secret' });
	assert.equal(described.mode, 'telegram');
	assert.equal(described.proxies, 1);
	assert.equal(JSON.stringify(described).includes('secret'), false);
});

test('an unfinished upload is hidden from lists, search and recent until it finishes', async () => {
	const { db } = await import('../src/lib/server/db.js');
	const files = await import('../src/lib/server/files.js');
	const now = new Date().toISOString();
	const uid = Number(
		db
			.prepare('INSERT INTO users(tg_id,first_name,created_at) VALUES (?,?,?)')
			.run('pending-' + Date.now(), 'Pending', now).lastInsertRowid
	);

	const draft = files.initUpload(uid, {
		parentId: null,
		name: 'draft.bin',
		size: 10,
		mime: 'application/octet-stream',
		totalParts: 1
	});

	assert.equal(files.listFolder(uid, null).length, 0, 'pending rows do not list');
	assert.equal(files.search(uid, 'draft').length, 0, 'pending rows do not search');
	assert.equal(files.listRecent(uid).length, 0, 'pending rows do not appear in recent');
	assert.equal(files.usage(uid).files, 0, 'pending rows are not counted');

	files.addPart(draft.id, 0, { size: 10 });
	db.prepare("UPDATE files SET storage = 'local' WHERE id = ?").run(draft.id);

	assert.equal(files.listFolder(uid, null).length, 1, 'a finished upload lists');
	assert.equal(files.search(uid, 'draft').length, 1);
});

test('re-sending a part replaces it instead of duplicating', async () => {
	const { db } = await import('../src/lib/server/db.js');
	const files = await import('../src/lib/server/files.js');
	const now = new Date().toISOString();
	const uid = Number(
		db
			.prepare('INSERT INTO users(tg_id,first_name,created_at) VALUES (?,?,?)')
			.run('parts-' + Date.now(), 'Parts', now).lastInsertRowid
	);
	const f = files.initUpload(uid, {
		parentId: null,
		name: 'retry.bin',
		size: 20,
		mime: 'application/octet-stream',
		totalParts: 2
	});
	files.addPart(f.id, 0, { size: 10 });
	files.addPart(f.id, 0, { size: 10 });
	files.addPart(f.id, 1, { size: 10 });
	assert.equal(files.partsOf(f.id).length, 2);
	assert.equal(files.partsOf(f.id).reduce((sum, p) => sum + p.size, 0), 20);
});
