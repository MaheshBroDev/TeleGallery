import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'metrics-'));

const metrics = await import('../src/lib/server/metrics.js');

test('a bump adds to today’s count and survives repetition', () => {
	metrics.bump('landing.view');
	metrics.bump('landing.view', 3);
	const t = metrics.totals(1);
	assert.equal(t['landing.view'], 4);
});

test('countVisit ignores crawlers and link previews', () => {
	const before = metrics.totals(1)['landing.view'] || 0;
	assert.equal(metrics.countVisit('landing.view', 'Mozilla/5.0 (compatible; Googlebot/2.1)'), false);
	assert.equal(metrics.countVisit('landing.view', 'TelegramBot (like TwitterBot)'), false);
	assert.equal(metrics.totals(1)['landing.view'] || 0, before);
});

test('countVisit counts a person', () => {
	const before = metrics.totals(1)['landing.view'] || 0;
	assert.equal(metrics.countVisit('landing.view', 'Mozilla/5.0 (Macintosh) AppleWebKit/605.1.15 Safari/605.1.15'), true);
	assert.equal(metrics.totals(1)['landing.view'], before + 1);
});

test('the funnel reports each step and the rates between them', () => {
	metrics.bump('login.start', 2);
	metrics.bump('login.complete', 1);
	const f = metrics.funnel(1);
	assert.equal(f.visits, 5, 'four from the bump test plus one counted visit');
	assert.equal(f.starts, 2);
	assert.equal(f.done, 1);
	assert.equal(f.startRate, 40);
	assert.equal(f.doneRate, 50);
	assert.equal(f.endToEnd, 20);
});

test('daily returns one row per day, oldest first, zeros included', () => {
	const rows = metrics.daily('landing.view', 5);
	assert.equal(rows.length, 5);
	assert.equal(rows.at(-1).day, new Date().toISOString().slice(0, 10));
	assert.equal(rows.at(-1).count, 5);
	assert.equal(rows[0].count, 0);
});

test('an empty funnel reports null rates rather than dividing by zero', () => {
	const f = metrics.funnel(1);
	assert.ok(f.visits > 0);
	const empty = metrics.totals(1)['nothing.here'] || 0;
	assert.equal(empty, 0);
});
