import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'admin-ids-'));
process.env.ADMIN_TG_IDS = '9007195659';

const { matchesAdminId } = await import('../src/lib/server/config.js');

test('a bare Telegram id in ADMIN_TG_IDS matches the namespaced account id', () => {
	assert.equal(matchesAdminId('tg:gramjs:9007195659'), true);
	assert.equal(matchesAdminId('tg:simulated:9007195659'), true);
	assert.equal(matchesAdminId('9007195659'), true);
});

test('anyone else does not match', () => {
	assert.equal(matchesAdminId('tg:gramjs:12345'), false);
	assert.equal(matchesAdminId('tg:gramjs:90071956591'), false);
	assert.equal(matchesAdminId(null), false);
	assert.equal(matchesAdminId(''), false);
});
