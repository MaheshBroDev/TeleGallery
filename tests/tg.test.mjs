import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'tg-account-'));
process.env.TG_PROVIDER = 'simulated';

const { db, nowIso } = await import('../src/lib/server/db.js');
const store = await import('../src/lib/server/tg/store.js');
const { getProvider } = await import('../src/lib/server/tg/provider.js');
const { seal } = await import('../src/lib/server/tg/crypto.js');
const { readMedia } = await import('../src/lib/server/tg/account.js');
const auth = await import('../src/lib/server/auth.js');
const fileRoute = await import('../src/routes/api/tg/media/[chat]/[message]/file/+server.js');

const provider = await getProvider();

function seedUser(tgId = 'tg:simulated:test-one') {
	const info = db
		.prepare('INSERT INTO users (tg_id, username, first_name, is_demo, created_at) VALUES (?,?,?,0,?)')
		.run(tgId, 'tester', 'Test', nowIso());
	return Number(info.lastInsertRowid);
}

const userId = seedUser();
store.saveAccount(userId, {
	provider: 'simulated',
	sessionSealed: seal('sim:test'),
	phone: '+14155550123',
	profile: { tgUserId: 'sim-1', username: 'tester', displayName: 'Test Person' }
});

async function loadChats() {
	const chats = await provider.listChats({});
	store.replaceChats(userId, chats);
	return chats;
}

test('sign-in asks for a code, rejects a wrong code, and completes', async () => {
	await assert.rejects(() => provider.startLogin({ phone: '415' }), /country code/);
	const started = await provider.startLogin({ phone: '+1 415 555 0123' });
	assert.equal(started.step, 'code');
	await assert.rejects(() => provider.submitCode({ state: started.state, code: '99999' }), /did not match/);
	const done = await provider.submitCode({ state: started.state, code: '12345' });
	assert.equal(done.step, 'ready');
	assert.match(done.session, /^sim:/);
	assert.equal(done.profile.displayName, 'Demo Person');
});

test('a number with two-step protection asks for the password', async () => {
	const started = await provider.startLogin({ phone: '+14155550129' });
	const need = await provider.submitCode({ state: started.state, code: '12345' });
	assert.equal(need.step, 'password');
	await assert.rejects(() => provider.submitPassword({ state: need.state, password: 'nope' }), /did not match/);
	const done = await provider.submitPassword({ state: need.state, password: 'demo1234' });
	assert.equal(done.step, 'ready');
});

test('fetching chats reports progress and marks the unavailable chat', async () => {
	const seen = [];
	const chats = await provider.listChats({ onProgress: ({ processed, total }) => seen.push(`${processed}/${total}`) });
	assert.equal(chats.length, 9);
	assert.equal(seen.length, 9);
	assert.equal(seen.at(-1), '9/9');
	const blocked = chats.filter((chat) => chat.unavailable);
	assert.equal(blocked.length, 1);
	assert.match(blocked[0].unavailableReason, /no longer available/);
	store.replaceChats(userId, chats);
	const listed = store.listChats(userId);
	assert.equal(listed.at(-1).unavailable, true);
	assert.equal(listed[0].unavailable, false);
});

test('a chat page is ordered newest first and the cursor opens the next page', async () => {
	const chatId = '-1001700000001';
	const first = await readMedia(userId, chatId, { limit: 24 });
	assert.equal(first.items.length, 24);
	assert.ok(first.nextCursor);
	const dates = first.items.map((item) => item.postedAt);
	assert.deepEqual(dates, [...dates].sort().reverse());
	const second = await readMedia(userId, chatId, { limit: 24, offsetId: first.nextCursor });
	assert.equal(second.items.length, 24);
	const firstIds = new Set(first.items.map((item) => item.messageId));
	assert.ok(second.items.every((item) => !firstIds.has(item.messageId)));
	assert.ok(second.items[0].postedAt < first.items.at(-1).postedAt);
});

test('oldest first starts at the oldest message', async () => {
	const chatId = '-1001700000003';
	const oldest = await readMedia(userId, chatId, { limit: 12, order: 'asc' });
	const dates = oldest.items.map((item) => item.postedAt);
	assert.deepEqual(dates, [...dates].sort());
	const ids = oldest.items.map((item) => item.messageId);
	assert.deepEqual(ids, [...ids].sort((a, b) => a - b));
	assert.ok(Math.max(...ids) < 90);
	const newest = await readMedia(userId, chatId, { limit: 12 });
	assert.ok(newest.items[0].postedAt > oldest.items[0].postedAt);
});

test('every type filter returns only that type', async () => {
	const chats = {
		image: '-1001700000001',
		video: '-1001700000002',
		audio: '-1001700000006',
		document: '-1001700000002',
		archive: '-1001700000005'
	};
	for (const [filter, chatId] of Object.entries(chats)) {
		const page = await readMedia(userId, chatId, { filter, limit: 20 });
		assert.ok(page.items.length > 0, `${filter} has items`);
		assert.ok(
			page.items.every((item) => item.kind === filter),
			`${filter} page holds only ${filter}`
		);
		const all = await readMedia(userId, chatId, { limit: 20 });
		assert.ok(all.items.length >= page.items.length);
	}
});

test('a favorite survives a reload, a refetch, and appears in saved', async () => {
	const chatId = '-1001700000004';
	const page = await readMedia(userId, chatId, { limit: 6 });
	const target = page.items[0];
	assert.equal(target.favorite, false);
	const updated = store.setMediaFlags(userId, chatId, target.messageId, { favorite: true });
	assert.equal(updated.favorite, true);
	store.upsertMedia(userId, chatId, page.items);
	assert.equal(store.getMedia(userId, chatId, target.messageId).favorite, true);
	const saved = store.listSaved({ userId });
	assert.ok(saved.items.some((item) => item.messageId === target.messageId && item.chatId === chatId));
	const again = await readMedia(userId, chatId, { limit: 6, fresh: true });
	assert.equal(again.stale, false);
	assert.equal(again.items.find((item) => item.messageId === target.messageId).favorite, true);
});

test('the first page is served stale from the store and fresh bypasses it', async () => {
	const chatId = '-1001700000004';
	const cached = await readMedia(userId, chatId, { limit: 6 });
	assert.equal(cached.stale, true);
	assert.ok(cached.items.length > 0);
	assert.equal(cached.nextCursor, null);
	const live = await readMedia(userId, chatId, { limit: 6, fresh: true });
	assert.equal(live.stale, false);
	assert.ok(live.items.length > 0);
	assert.ok(live.nextCursor);
});

test('oldest first bypasses the stored window instead of showing its far end', async () => {
	const chatId = '-1001700000001';
	const newest = await readMedia(userId, chatId, { limit: 4 });
	assert.equal(newest.stale, true);
	const oldest = await readMedia(userId, chatId, { limit: 4, order: 'asc' });
	assert.equal(oldest.stale, false);
	assert.ok(oldest.items[0].postedAt < newest.items.at(-1).postedAt);
});

test('saved pages walk backwards without repeating', async () => {
	const chatId = '-1001700000007';
	const page = await readMedia(userId, chatId, { limit: 10 });
	for (const item of page.items.slice(0, 5)) {
		store.setMediaFlags(userId, chatId, item.messageId, { favorite: true });
	}
	const first = store.listSaved({ userId, limit: 3 });
	assert.equal(first.items.length, 3);
	store.setMediaFlags(userId, chatId, page.items[5].messageId, { favorite: true });
	const second = store.listSaved({ userId, limit: 3, cursor: first.nextCursor });
	const seen = new Set(first.items.map((item) => `${item.chatId}:${item.messageId}`));
	assert.ok(second.items.every((item) => !seen.has(`${item.chatId}:${item.messageId}`)));
});

test('an unavailable file cannot be downloaded', async () => {
	const chatId = '-1001700000005';
	let cursor = null;
	let found = null;
	for (let round = 0; round < 8 && !found; round++) {
		const page = await readMedia(userId, chatId, { limit: 24, offsetId: cursor });
		found = page.items.find((item) => item.available === false) || null;
		cursor = page.nextCursor;
		if (!cursor) break;
	}
	assert.ok(found, 'the fixture keeps at least one unavailable file');
	const sessionId = auth.createSession(userId).id;
	const event = {
		params: { chat: chatId, message: String(found.messageId) },
		url: new URL('http://local/api/tg/media/x/file'),
		request: new Request('http://local/api/tg/media/x/file'),
		cookies: { get: (key) => (key === auth.SESSION_COOKIE ? sessionId : undefined) }
	};
	const response = await fileRoute.GET(event);
	assert.equal(response.status, 409);
	const body = await response.json();
	assert.match(body.error, /no longer available/);
});

test('an unavailable chat cannot be opened', async () => {
	await assert.rejects(() => readMedia(userId, '-1001700000009', { limit: 5 }), /no longer available/);
});
