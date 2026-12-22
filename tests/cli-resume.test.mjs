import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);

test('teledrive put resumes a matching pending upload and retries transient part failures', async () => {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'teledrive-cli-'));
	const home = path.join(dir, 'home');
	const filePath = path.join(dir, 'resume.bin');
	const bytes = Buffer.from([10, 10, 10, 10, 20, 20, 20, 20]);
	fs.writeFileSync(filePath, bytes);
	const fingerprint = crypto.createHash('sha256').update(bytes).digest('hex');
	const token = 'tgd_cli_test_token';

	const seen = { initCalls: 0, partIndexes: [], partAttempts: 0, completeCalls: 0 };
	const server = http.createServer((req, res) => {
		const chunks = [];
		req.on('data', (chunk) => chunks.push(chunk));
		req.on('end', () => {
			if (req.headers.authorization !== `Bearer ${token}`) {
				res.writeHead(401, { 'content-type': 'application/json' });
				res.end(JSON.stringify({ error: 'Not authenticated' }));
				return;
			}
			const body = Buffer.concat(chunks);
			const send = (status, value) => {
				res.writeHead(status, { 'content-type': 'application/json' });
				res.end(JSON.stringify(value));
			};
			const url = new URL(req.url, 'http://local');
			if (req.method === 'GET' && url.pathname === '/api/v1/uploads') {
				return send(200, {
					uploads: [
						{
							uploadId: 'up1',
							name: 'resume.bin',
							size: 8,
							parentId: null,
							partSize: 4,
							parts: 2,
							received: [0],
							fingerprint
						}
					]
				});
			}
			if (req.method === 'GET' && url.pathname === '/api/v1/uploads/up1') {
				return send(200, {
					uploadId: 'up1',
					name: 'resume.bin',
					size: 8,
					parentId: null,
					partSize: 4,
					parts: 2,
					received: [0],
					fingerprint
				});
			}
			if (req.method === 'POST' && url.pathname === '/api/v1/uploads') {
				seen.initCalls++;
				return send(500, { error: 'should have resumed instead of initializing' });
			}
			const part = /^\/api\/v1\/uploads\/up1\/parts\/(\d+)$/.exec(url.pathname);
			if (req.method === 'PUT' && part) {
				const index = Number(part[1]);
				seen.partIndexes.push(index);
				seen.partAttempts++;
				if (seen.partAttempts === 1) return send(500, { error: 'temporary failure' });
				if (index !== 1) return send(400, { error: 'wrong part resumed' });
				if (body.length !== 4 || !body.equals(bytes.subarray(4))) {
					return send(400, { error: 'wrong part bytes' });
				}
				return send(200, { ok: true, index, size: 4 });
			}
			if (req.method === 'POST' && url.pathname === '/api/v1/uploads/up1/complete') {
				seen.completeCalls++;
				return send(200, { file: { id: 'file1', name: 'resume.bin', size: 8 } });
			}
			send(404, { error: 'not found' });
		});
	});
	await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
	const port = server.address().port;
	fs.mkdirSync(path.join(home, '.config', 'teledrive'), { recursive: true });
	fs.writeFileSync(
		path.join(home, '.config', 'teledrive', 'config.json'),
		JSON.stringify({ base: `http://127.0.0.1:${port}`, token })
	);

	const env = {
		...process.env,
		HOME: home,
		NO_PROXY: '*',
		no_proxy: '*'
	};
	try {
		const { stdout } = await run(process.execPath, ['cli/teledrive.mjs', 'put', filePath], {
			cwd: path.resolve('.'),
			env,
			timeout: 20000
		});
		assert.match(stdout, /file1/);
	} finally {
		await new Promise((resolve) => server.close(resolve));
	}
	assert.equal(seen.initCalls, 0);
	assert.equal(seen.completeCalls, 1);
	assert.equal(seen.partAttempts, 2);
	assert.deepEqual(seen.partIndexes, [1, 1]);
});
