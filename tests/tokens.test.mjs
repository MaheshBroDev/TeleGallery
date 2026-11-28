import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'tokens-'));

const { db } = await import('../src/lib/server/db.js');
const auth = await import('../src/lib/server/auth.js');
const tokens = await import('../src/lib/server/tokens.js');

const userId = auth.upsertUser({ tgId: 'tg:test:token-user', username: 'tokenuser', firstName: 'Tess' });

test('a created token resolves to its owner', () => {
	const created = tokens.createToken(userId, 'cli');
	assert.match(created.token, /^tgd_[0-9a-f]{48}$/);
	const found = tokens.resolveToken(created.token);
	assert.equal(found.user.id, userId);
	assert.equal(found.user.username, 'tokenuser');
});

test('the raw token is never stored', () => {
	const created = tokens.createToken(userId, 'plain');
	const row = db.prepare('SELECT hash, prefix FROM api_tokens WHERE id = ?').get(created.id);
	assert.notEqual(row.hash, created.token);
	assert.match(row.hash, /^[0-9a-f]{64}$/);
	assert.equal(row.prefix, created.token.slice(0, 12));
});

test('a revoked token stops working', () => {
	const created = tokens.createToken(userId, 'short lived');
	assert.ok(tokens.resolveToken(created.token));
	assert.equal(tokens.revokeToken(userId, created.id), true);
	assert.equal(tokens.resolveToken(created.token), null);
});

test('revoking twice reports no change, and another user cannot revoke', () => {
	const created = tokens.createToken(userId, 'mine');
	assert.equal(tokens.revokeToken(userId + 99, created.id), false);
	assert.equal(tokens.revokeToken(userId, created.id), true);
	assert.equal(tokens.revokeToken(userId, created.id), false);
});

test('a malformed or foreign string resolves to nothing', () => {
	assert.equal(tokens.resolveToken(''), null);
	assert.equal(tokens.resolveToken('bearer'), null);
	assert.equal(tokens.resolveToken('tgd_deadbeef'), null);
	assert.equal(tokens.resolveToken(`tgd_${'0'.repeat(48)}`), null);
});

test('listing shows prefixes, never secrets', () => {
	const created = tokens.createToken(userId, 'listed');
	const rows = tokens.listTokens(userId);
	const mine = rows.find((row) => row.id === created.id);
	assert.ok(mine);
	assert.equal(mine.prefix, created.token.slice(0, 12));
	assert.equal(mine.revokedAt, null);
	assert.equal(JSON.stringify(rows).includes(created.token), false);
});
