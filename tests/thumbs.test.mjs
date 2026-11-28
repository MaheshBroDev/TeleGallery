import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'thumbs-'));

const { thumbPath, freshThumb, writeThumb, sweepThumbs, THUMB_TTL_MS } = await import(
	'../src/lib/server/tg/thumbs.js'
);

const DAY = 24 * 60 * 60 * 1000;

test('a written thumbnail is fresh', () => {
	const file = thumbPath(7, '-1001', 42);
	writeThumb(file, Buffer.from([0xff, 0xd8, 0xff, 0xd9]));
	const stat = freshThumb(file);
	assert.ok(stat);
	assert.equal(stat.size, 4);
	assert.ok(fs.existsSync(file));
});

test('a thumbnail older than a month is not fresh', () => {
	const file = thumbPath(7, '-1001', 43);
	writeThumb(file, Buffer.from([1, 2, 3]));
	const old = Date.now() - 31 * DAY;
	fs.utimesSync(file, old / 1000, old / 1000);
	assert.equal(freshThumb(file), null);
});

test('the sweep removes stale thumbnails and keeps fresh ones', () => {
	const stale = thumbPath(8, '-2002', 1);
	const warm = thumbPath(8, '-2002', 2);
	writeThumb(stale, Buffer.from([9]));
	writeThumb(warm, Buffer.from([9]));
	const old = Date.now() - 40 * DAY;
	fs.utimesSync(stale, old / 1000, old / 1000);

	const result = sweepThumbs();
	assert.ok(result.removed >= 1);
	assert.equal(fs.existsSync(stale), false);
	assert.equal(fs.existsSync(warm), true);
});

test('the window is thirty days', () => {
	assert.equal(THUMB_TTL_MS, 30 * DAY);
});

test('an empty or missing file is never fresh', () => {
	const file = thumbPath(9, '-3003', 1);
	fs.mkdirSync(path.dirname(file), { recursive: true });
	fs.writeFileSync(file, Buffer.alloc(0));
	assert.equal(freshThumb(file), null);
	assert.equal(freshThumb(thumbPath(9, '-3003', 999)), null);
});
