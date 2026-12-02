import { test } from 'node:test';
import assert from 'node:assert/strict';

const { peerKey, withPeer, rememberDialogs, hasFreshPeers } = await import(
	'../src/lib/server/tg/peers.js'
);

function fakeClient({ session = 'session', dialogs = [], entityFails = true } = {}) {
	const calls = { entity: 0, dialogs: 0 };
	return {
		session: { save: () => session },
		calls,
		async getInputEntity(id) {
			calls.entity += 1;
			if (entityFails) throw new Error('not found');
			return { id: Number(id), accessHash: 1 };
		},
		async getDialogs() {
			calls.dialogs += 1;
			return dialogs;
		}
	};
}

test('withPeer scans once and serves the next request from the session cache', async () => {
	const key = peerKey('session-a');
	const client = fakeClient({ dialogs: [{ entity: { id: 101 }, inputEntity: { id: 101, accessHash: 1 } }] });
	const peer = await withPeer(client, '101', async (found) => found.accessHash, key);
	assert.equal(peer, 1);
	assert.equal(client.calls.entity, 1);
	assert.equal(client.calls.dialogs, 1);

	const next = fakeClient();
	const cached = await withPeer(next, '101', async (found) => found.accessHash, key);
	assert.equal(cached, 1);
	assert.equal(next.calls.dialogs, 0);
	assert.equal(next.calls.entity, 0);
});

test('a stale access hash retries the one chat without clearing the session cache', async () => {
	const key = peerKey('session-b');
	await rememberDialogs(
		fakeClient(),
		[
			{ entity: { id: 201 }, inputEntity: { id: 201, accessHash: 'keep' } },
			{ entity: { id: 202 }, inputEntity: { id: 202, accessHash: 2 } }
		],
		key
	);
	const client = fakeClient({ dialogs: [{ entity: { id: 202 }, inputEntity: { id: 202, accessHash: 2 } }] });
	let runs = 0;
	const peer = await withPeer(
		client,
		'202',
		async (found) => {
			runs += 1;
			if (runs === 1) throw new Error('PEER_ID_INVALID');
			return found.accessHash;
		},
		key
	);
	assert.equal(peer, 2);
	assert.equal(client.calls.dialogs, 1);

	const other = fakeClient({ entityFails: true });
	assert.equal(await withPeer(other, '201', async (found) => found.accessHash, key), 'keep');
	assert.equal(other.calls.dialogs, 0);
	assert.equal(other.calls.entity, 0);
});

test('peer caches are isolated by the account session key', async () => {
	const a = fakeClient({ dialogs: [{ entity: { id: 9 }, inputEntity: { accessHash: 'A' } }] });
	const b = fakeClient({ dialogs: [{ entity: { id: 9 }, inputEntity: { accessHash: 'B' } }] });
	assert.equal(await withPeer(a, '9', async (found) => found.accessHash, peerKey('account-a')), 'A');
	assert.equal(await withPeer(b, '9', async (found) => found.accessHash, peerKey('account-b')), 'B');
});

test('a completed dialog scan marks the cache fresh before any client is opened', async () => {
	const key = peerKey('session-c');
	assert.equal(hasFreshPeers(key), false);
	await rememberDialogs(fakeClient(), [{ entity: { id: 303 }, inputEntity: { accessHash: 3 } }], key);
	assert.equal(hasFreshPeers(key), true);
	assert.equal(hasFreshPeers(peerKey('session-d')), false);
});
