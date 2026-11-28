import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPool } from '../src/lib/server/tg/pool.js';

function opener() {
	const state = { opened: 0, closed: 0 };
	const open = async (session) => {
		state.opened++;
		return {
			session,
			async disconnect() {
				state.closed++;
			}
		};
	};
	return { state, open };
}

test('two calls on the same session connect once', async () => {
	const { state, open } = opener();
	const pool = createPool({ open, idleMs: 60000 });
	const seen = [];
	await pool.withClient('s1', async (client) => seen.push(client.session));
	await pool.withClient('s1', async (client) => seen.push(client.session));
	assert.equal(state.opened, 1);
	assert.deepEqual(seen, ['s1', 's1']);
	assert.equal(pool.size(), 1);
});

test('a different session gets its own connection', async () => {
	const { state, open } = opener();
	const pool = createPool({ open, idleMs: 60000 });
	await pool.withClient('s1', async () => {});
	await pool.withClient('s2', async () => {});
	assert.equal(state.opened, 2);
	assert.equal(pool.size(), 2);
});

test('an idle connection is dropped and was disconnected', async () => {
	const { state, open } = opener();
	const pool = createPool({ open, idleMs: 20 });
	await pool.withClient('s1', async () => {});
	assert.equal(pool.size(), 1);
	await new Promise((resolve) => setTimeout(resolve, 80));
	assert.equal(pool.size(), 0);
	assert.equal(state.closed, 1);
});

test('the pool stops growing past its cap', async () => {
	const { state, open } = opener();
	const pool = createPool({ open, idleMs: 60000, max: 2 });
	await pool.withClient('a', async () => {});
	await pool.withClient('b', async () => {});
	await pool.withClient('c', async () => {});
	assert.ok(pool.size() <= 2, `size was ${pool.size()}`);
	assert.equal(state.opened, 3);
	assert.equal(state.closed, 1);
});

test('a call in flight is never evicted', async () => {
	const { open } = opener();
	const pool = createPool({ open, idleMs: 10, max: 1 });
	let held = 0;
	await pool.withClient('a', async () => {
		await pool.withClient('b', async () => {});
		held = pool.size();
	});
	assert.ok(held >= 2, 'the busy connection stayed while a second one was opened');
	await new Promise((resolve) => setTimeout(resolve, 60));
	assert.equal(pool.size(), 0);
});
