import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'chat-media-'));

const { db, nowIso } = await import('../src/lib/server/db.js');
const store = await import('../src/lib/server/tg/store.js');

const userId = Number(
	db
		.prepare('INSERT INTO users (tg_id, username, first_name, is_demo, created_at) VALUES (?,?,?,0,?)')
		.run('tg:cache:test', 'cache', 'Cache', nowIso()).lastInsertRowid
);

const chatId = '-1001700999999';
store.upsertMedia(userId, chatId, [
	{ messageId: 1, kind: 'image', name: 'one.jpg', mime: 'image/jpeg', size: 10, postedAt: '2026-01-01T00:00:00.000Z', available: true },
	{ messageId: 2, kind: 'video', name: 'two.mp4', mime: 'video/mp4', size: 20, postedAt: '2026-01-02T00:00:00.000Z', available: true },
	{ messageId: 3, kind: 'image', name: 'three.jpg', mime: 'image/jpeg', size: 30, postedAt: '2026-01-03T00:00:00.000Z', available: true }
]);

test('stored chat media pages newest first with a message-id cursor', () => {
	const first = store.listChatMedia(userId, chatId, { limit: 2 });
	assert.deepEqual(
		first.items.map((item) => item.messageId),
		[3, 2]
	);
	assert.equal(first.nextCursor, '2');

	const older = store.listChatMedia(userId, chatId, { limit: 2, cursor: '2' });
	assert.deepEqual(
		older.items.map((item) => item.messageId),
		[1]
	);
	assert.equal(older.nextCursor, null);
});

test('stored chat media filters by kind', () => {
	const images = store.listChatMedia(userId, chatId, { filter: 'image', limit: 5 });
	assert.deepEqual(
		images.items.map((item) => item.messageId),
		[3, 1]
	);
	const videos = store.listChatMedia(userId, chatId, { filter: 'video', limit: 5 });
	assert.deepEqual(
		videos.items.map((item) => item.messageId),
		[2]
	);
});

const chatRow = (id, title, unavailable = false) => ({
	chatId: id,
	title,
	kind: 'group',
	username: null,
	about: null,
	mediaCount: 0,
	unavailable,
	unavailableReason: null,
	lastMessageAt: '2026-01-01T00:00:00.000Z'
});

test('chat lists can be counted, filtered and capped without losing the cached count', () => {
	store.replaceChats(userId, [chatRow('c1', 'One'), chatRow('c2', 'Gone', true)], { prune: true });
	store.upsertMedia(userId, 'c1', [
		{ messageId: 5, kind: 'image', name: 'five.jpg', mime: 'image/jpeg', size: 1, postedAt: '2026-01-01T00:00:00.000Z', available: true }
	]);

	assert.equal(store.countChats(userId), 2);
	assert.deepEqual(
		store.listChats(userId, { availableOnly: true }).map((chat) => chat.chatId),
		['c1']
	);
	assert.equal(store.listChats(userId, { limit: 1 }).length, 1);
	assert.equal(store.listChats(userId).find((chat) => chat.chatId === 'c1').mediaCount, 1);
});

test('a pruned chat loses its cached media too', () => {
	store.replaceChats(userId, [chatRow('c1', 'One'), chatRow('c3', 'Left')], { prune: true });
	store.upsertMedia(userId, 'c3', [
		{ messageId: 6, kind: 'image', name: 'six.jpg', mime: 'image/jpeg', size: 1, postedAt: '2026-01-01T00:00:00.000Z', available: true }
	]);
	store.replaceChats(userId, [chatRow('c1', 'One')], { prune: true });

	assert.equal(store.countChats(userId), 1);
	assert.equal(store.getMedia(userId, 'c3', 6), null);
});
