#!/usr/bin/env node
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';

const CONFIG_DIR = path.join(os.homedir(), '.config', 'teledrive');
const CONFIG_FILE = path.join(CONFIG_DIR, 'config.json');
const DEFAULT_BASE = 'https://teledrive.mbro.win';

function readConfig() {
	let file = {};
	try {
		file = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
	} catch {}
	return {
		base: process.env.TELEDRIVE_URL || file.base || DEFAULT_BASE,
		token: process.env.TELEDRIVE_TOKEN || file.token || ''
	};
}

function writeConfig(config) {
	fs.mkdirSync(CONFIG_DIR, { recursive: true });
	fs.writeFileSync(CONFIG_FILE, `${JSON.stringify(config, null, 2)}\n`, { mode: 0o600 });
	fs.chmodSync(CONFIG_FILE, 0o600);
}

function fail(message) {
	console.error(`teledrive: ${message}`);
	process.exit(1);
}

function human(bytes) {
	const units = ['B', 'KB', 'MB', 'GB', 'TB'];
	let value = Number(bytes) || 0;
	let unit = 0;
	while (value >= 1024 && unit < units.length - 1) {
		value /= 1024;
		unit++;
	}
	return `${value.toFixed(value >= 10 || unit === 0 ? 0 : 1)} ${units[unit]}`;
}

function parseArgs(argv) {
	const args = { _: [], flags: {} };
	for (let i = 0; i < argv.length; i++) {
		const item = argv[i];
		if (item.startsWith('--')) {
			const [key, inline] = item.slice(2).split('=');
			if (inline !== undefined) args.flags[key] = inline;
			else if (argv[i + 1] && !argv[i + 1].startsWith('--')) args.flags[key] = argv[++i];
			else args.flags[key] = true;
		} else {
			args._.push(item);
		}
	}
	return args;
}

function client() {
	const { base, token } = readConfig();
	if (!token) fail('no API token. Run: teledrive login --token tgd_... --url https://your-host');
	const root = base.replace(/\/+$/, '');
	const headers = { authorization: `Bearer ${token}` };

	async function call(pathname, options = {}) {
		let response;
		try {
			response = await fetch(`${root}${pathname}`, {
				...options,
				headers: { ...headers, ...(options.headers || {}) }
			});
		} catch {
			const error = new Error('The connection dropped. Trying again.');
			error.retryable = true;
			throw error;
		}
		const type = response.headers.get('content-type') || '';
		const body = type.includes('application/json') ? await response.json().catch(() => ({})) : null;
		if (!response.ok) {
			const reason = body?.error || `${response.status} ${response.statusText}`;
			const error = new Error(reason);
			error.status = response.status;
			error.retryable = response.status >= 500 || [408, 429, 499].includes(response.status);
			throw error;
		}
		return { response, body };
	}

	return { root, call };
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function retry(fn, attempts = 4) {
	let last;
	for (let attempt = 0; attempt < attempts; attempt++) {
		try {
			return await fn();
		} catch (error) {
			last = error;
			if (!error.retryable || attempt === attempts - 1) throw error;
			await sleep(400 * 2 ** attempt);
		}
	}
	throw last;
}

async function doLogin(args) {
	const token = args.flags.token || process.env.TELEDRIVE_TOKEN;
	if (!token) fail('pass --token tgd_... (create one on the Helper page)');
	const base = String(args.flags.url || args.flags.base || DEFAULT_BASE).replace(/\/+$/, '');
	const previous = readConfig();
	writeConfig({ base, token });
	try {
		const { body } = await client().call('/api/v1/me');
		console.log(`signed in as ${body.user.username || body.user.firstName || body.user.id}`);
		const limit = body.usage?.limit ? ` of ${human(body.usage.limit)}` : '';
		console.log(`using ${human(body.usage?.bytes || 0)}${limit}`);
	} catch (error) {
		if (previous.token) writeConfig(previous);
		fail(`that token did not work: ${error.message}`);
	}
}

async function doWhoami() {
	const { body } = await client().call('/api/v1/me');
	console.log(JSON.stringify(body, null, 2));
}

async function doList(args) {
	const params = [];
	if (args.flags.parent) params.push(`parent=${encodeURIComponent(args.flags.parent)}`);
	if (args.flags.q) params.push(`q=${encodeURIComponent(args.flags.q)}`);
	if (args.flags.json) params.push('limit=500');
	const { body } = await client().call(`/api/v1/files${params.length ? `?${params.join('&')}` : ''}`);
	if (args.flags.json) {
		console.log(JSON.stringify(body, null, 2));
		return;
	}
	if (!body.files.length) {
		console.log('(empty)');
		return;
	}
	for (const file of body.files) {
		const kind = file.kind === 'folder' ? 'dir ' : 'file';
		console.log(`${kind}  ${String(file.id).padEnd(26)}  ${human(file.size).padStart(9)}  ${file.name}`);
	}
}

async function doMkdir(args) {
	const name = args._[1];
	if (!name) fail('usage: teledrive mkdir <name>');
	const { body } = await client().call('/api/v1/files', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ kind: 'folder', name, parentId: args.flags.parent || null })
	});
	console.log(`${body.file.id}  ${body.file.name}`);
}

async function fingerprintOf(file, size) {
	const length = Math.min(size, 1024 * 1024);
	const fd = await fsp.open(file, 'r');
	const buffer = Buffer.alloc(length);
	try {
		let read = 0;
		while (read < length) {
			const { bytesRead } = await fd.read(buffer, read, length - read, read);
			if (!bytesRead) break;
			read += bytesRead;
		}
		return crypto.createHash('sha256').update(buffer.subarray(0, read)).digest('hex');
	} finally {
		await fd.close();
	}
}

function handleFrom(init) {
	return {
		uploadId: init.uploadId,
		partSize: init.partSize,
		parts: init.parts,
		received: Array.isArray(init.received) ? init.received : []
	};
}

async function uploadOne({ root, call }, file, parentId) {
	const stat = await fsp.stat(file);
	const name = path.basename(file);
	if (!stat.isFile()) throw new Error(`${file} is not a file`);

	const fingerprint = await fingerprintOf(file, stat.size);
	let handle = null;
	let { body: pendingBody } = await retry(() => call('/api/v1/uploads'));
	const existing = (pendingBody.uploads || []).find(
		(item) =>
			item.fingerprint === fingerprint &&
			item.size === stat.size &&
			(item.parentId ?? null) === (parentId || null)
	);
	if (existing) {
		const status = await retry(() => call(`/api/v1/uploads/${existing.uploadId}`));
		handle = handleFrom(status.body);
	} else {
		const init = await retry(() =>
			call('/api/v1/uploads', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({
					name,
					size: stat.size,
					parentId: parentId || null,
					mime: guessType(name),
					fingerprint
				})
			})
		);
		handle = handleFrom(init.body);
	}

	const have = new Set((handle.received || []).map(Number));
	const fd = await fsp.open(file, 'r');
	let sent = have.size ? handle.partSize * have.size : 0;
	let before = 0;
	if (process.stderr.isTTY) {
		before = sent;
		process.stderr.write(
			`\r${name}: ${Math.min(100, Math.round((sent / stat.size) * 100))}%  `
		);
	}
	try {
		for (let index = 0; index < handle.parts; index++) {
			if (have.has(index)) continue;
			const start = index * handle.partSize;
			const length = Math.min(handle.partSize, stat.size - start);
			const buffer = Buffer.alloc(length);
			await fd.read(buffer, 0, length, start);
			await retry(() =>
				call(`/api/v1/uploads/${handle.uploadId}/parts/${index}`, {
					method: 'PUT',
					headers: { 'content-type': 'application/octet-stream' },
					body: buffer
				})
			);
			have.add(index);
			sent += length;
			if (process.stderr.isTTY) {
				process.stderr.write(`\r${name}: ${Math.min(100, Math.round((sent / stat.size) * 100))}%  `);
			}
		}
	} finally {
		await fd.close();
	}
	if (process.stderr.isTTY) {
		if (!before) process.stderr.write('\r');
		else process.stderr.write('\r');
	}
	const done = await retry(() => call(`/api/v1/uploads/${handle.uploadId}/complete`, { method: 'POST' }));
	return done.body.file;
}


async function doPut(args) {
	const files = args._.slice(1);
	if (!files.length) fail('usage: teledrive put <file...> [--parent <id>]');
	const api = client();
	for (const file of files) {
		const stored = await uploadOne(api, file, args.flags.parent);
		if (stored) console.log(`${stored.id}  ${human(stored.size).padStart(9)}  ${stored.name}`);
	}
}

async function doGet(args) {
	const id = args._[1];
	if (!id) fail('usage: teledrive get <id> [--out file]');
	const { call } = client();
	const api = client();
	const list = await call('/api/v1/files?limit=500');
	const found = list.body.files.find((file) => file.id === id);
	const name = args.flags.out || found?.name || id;
	const response = await fetch(`${api.root}/api/v1/files/${id}/content`, {
		headers: { authorization: `Bearer ${readConfig().token}` }
	});
	if (!response.ok) fail(`download failed: ${response.status}`);
	const total = Number(response.headers.get('content-length')) || 0;
	let written = 0;
	const out = fs.createWriteStream(name);
	for await (const chunk of response.body) {
		written += chunk.length;
		out.write(chunk);
		if (process.stderr.isTTY && total) process.stderr.write(`\r${name}: ${Math.round((written / total) * 100)}%  `);
	}
	out.end();
	await new Promise((resolve) => out.on('finish', resolve));
	if (process.stderr.isTTY) process.stderr.write('\r');
	console.log(`${name}  ${human(written)}`);
}

async function doRemove(args) {
	const ids = args._.slice(1);
	if (!ids.length) fail('usage: teledrive rm <id...> [--purge]');
	const { call } = client();
	for (const id of ids) {
		await call(`/api/v1/files/${id}${args.flags.purge ? '?purge=1' : ''}`, { method: 'DELETE' });
		console.log(`removed ${id}`);
	}
}

function walk(dir, base = dir) {
	const out = [];
	for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
		if (entry.name.startsWith('.')) continue;
		const full = path.join(dir, entry.name);
		if (entry.isDirectory()) out.push(...walk(full, base));
		else out.push({ full, relative: path.relative(base, full) });
	}
	return out;
}

async function doSync(args) {
	const source = args._[1];
	if (!source) fail('usage: teledrive sync <dir> [--parent <id>] [--delete]');
	const api = client();
	const parentId = args.flags.parent || null;
	const remote = await api.call(`/api/v1/files?limit=500${parentId ? `&parent=${parentId}` : ''}`);
	const byName = new Map(remote.body.files.map((file) => [file.name, file]));
	const local = walk(path.resolve(source));
	let uploaded = 0;
	let skipped = 0;

	for (const entry of local) {
		const stat = await fsp.stat(entry.full);
		const existing = byName.get(path.basename(entry.full));
		if (existing && existing.size === stat.size) {
			skipped++;
			continue;
		}
		if (args.flags['dry-run']) {
			console.log(`would upload ${entry.relative} (${human(stat.size)})`);
			continue;
		}
		const stored = await uploadOne(api, entry.full, parentId);
		if (stored) console.log(`uploaded ${entry.relative} -> ${stored.id}`);
		uploaded++;
	}

	if (args.flags.delete) {
		const names = new Set(local.map((entry) => path.basename(entry.full)));
		for (const [name, file] of byName) {
			if (names.has(name)) continue;
			if (args.flags['dry-run']) {
				console.log(`would remove ${name}`);
				continue;
			}
			await api.call(`/api/v1/files/${file.id}?purge=1`, { method: 'DELETE' });
			console.log(`removed ${name}`);
		}
	}

	console.log(`${uploaded} uploaded, ${skipped} unchanged, ${local.length} local files`);
}

function guessType(name) {
	const ext = path.extname(name).toLowerCase();
	const map = {
		'.jpg': 'image/jpeg',
		'.jpeg': 'image/jpeg',
		'.png': 'image/png',
		'.gif': 'image/gif',
		'.webp': 'image/webp',
		'.mp4': 'video/mp4',
		'.mov': 'video/quicktime',
		'.mp3': 'audio/mpeg',
		'.m4a': 'audio/mp4',
		'.pdf': 'application/pdf',
		'.zip': 'application/zip',
		'.txt': 'text/plain',
		'.json': 'application/json'
	};
	return map[ext] || 'application/octet-stream';
}

const commands = {
	login: doLogin,
	whoami: doWhoami,
	ls: doList,
	list: doList,
	mkdir: doMkdir,
	put: doPut,
	upload: doPut,
	get: doGet,
	download: doGet,
	rm: doRemove,
	remove: doRemove,
	sync: doSync
};

const [command] = process.argv.slice(2);
if (!command || command === '--help' || command === '-h' || command === 'help') {
	console.log(`teledrive — upload to your own drive

  teledrive login --token <token> [--url <base>]   save credentials
  teledrive whoami                                 account and usage
  teledrive ls [--parent <id>] [--q <text>] [--json]
  teledrive mkdir <name> [--parent <id>]
  teledrive put <file...> [--parent <id>]          upload files, resuming interrupted ones
  teledrive get <id> [--out <path>]                download a file
  teledrive rm <id...> [--purge]                   trash, or delete for good
  teledrive sync <dir> [--parent <id>] [--delete] [--dry-run]

Environment: TELEDRIVE_TOKEN, TELEDRIVE_URL
Config: ${CONFIG_FILE} (mode 600)`);
	process.exit(0);
}

const run = commands[command];
if (!run) fail(`unknown command "${command}". Try: teledrive --help`);

try {
	await run(parseArgs(process.argv.slice(2)));
} catch (error) {
	fail(error.message);
}
