import { db, nowIso } from '#lib/server/db.js';
import { UPLOAD_DIR, MAX_FILE_SIZE, PENDING_TTL_MS } from '#lib/server/config.js';
import { resolveToken } from '#lib/server/tokens.js';
import { initUpload, addPart, blobPath, renameFile, moveFile, trashFile } from '#lib/server/files.js';
import { finalizeUpload } from '#lib/server/upload.js';
import { streamFile } from '#lib/server/download.js';
import { storeBytes } from '#lib/server/apiUpload.js';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const DAV = '1, 2';

function authenticate(request) {
	const header = request.headers.get('authorization') || '';
	const match = /^Basic\s+(.+)$/i.exec(header.trim());
	if (!match) return null;
	const decoded = Buffer.from(match[1], 'base64').toString('utf8');
	const password = decoded.slice(decoded.indexOf(':') + 1);
	return resolveToken(password);
}

const unauthorized = () =>
	new Response('Authentication required', {
		status: 401,
		headers: { 'www-authenticate': 'Basic realm="TeleDrive", charset="UTF-8"' }
	});

function childrenOf(userId, parentId) {
	return db
		.prepare("SELECT * FROM files WHERE user_id = ? AND parent_id IS ? AND deleted_at IS NULL AND storage != 'pending' ORDER BY kind DESC, name")
		.all(userId, parentId ?? null);
}

function byName(userId, parentId, name) {
	return db
		.prepare("SELECT * FROM files WHERE user_id = ? AND parent_id IS ? AND deleted_at IS NULL AND storage != 'pending' AND name = ?")
		.get(userId, parentId ?? null, name);
}

function resolvePath(userId, segments) {
	let parentId = null;
	let row = null;
	for (const segment of segments) {
		row = byName(userId, parentId, segment);
		if (!row) return null;
		if (row.kind !== 'folder' && segment !== segments[segments.length - 1]) return null;
		parentId = row.kind === 'folder' ? row.id : parentId;
	}
	return { row, parentId };
}

const escapeXml = (value) =>
	String(value)
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;');

function entry(row, urlPath, isCollection) {
	const modified = new Date(row.updated_at || row.created_at || Date.now()).toUTCString();
	const props = [
		`<d:displayname>${escapeXml(row.name)}</d:displayname>`,
		`<d:getlastmodified>${modified}</d:getlastmodified>`,
		`<d:getetag>"${escapeXml(row.id)}-${escapeXml(row.updated_at || '')}"</d:getetag>`,
		isCollection
			? '<d:resourcetype><d:collection/></d:resourcetype>'
			: `<d:resourcetype/><d:getcontentlength>${Number(row.size) || 0}</d:getcontentlength><d:getcontenttype>${escapeXml(row.mime || 'application/octet-stream')}</d:getcontenttype>`
	];
	return `<d:response><d:href>${escapeXml(urlPath)}</d:href><d:propstat><d:prop>${props.join('')}</d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>`;
}

function multistatus(entries) {
	return `<?xml version="1.0" encoding="utf-8"?>\n<d:multistatus xmlns:d="DAV:">${entries.join('')}</d:multistatus>`;
}

const join = (segments) => (segments.length ? `/dav/${segments.map(encodeURIComponent).join('/')}` : '/dav/');
const joinChild = (segments, name) => `${join(segments).replace(/\/$/, '')}/${encodeURIComponent(name)}`;

function segmentsOf(params) {
	return String(params.path || '')
		.split('/')
		.filter(Boolean)
		.map((part) => decodeURIComponent(part));
}

export function OPTIONS() {
	return new Response(null, {
		status: 204,
		headers: {
			DAV: DAV,
			Allow: 'OPTIONS, GET, HEAD, PUT, DELETE, PROPFIND, MKCOL, MOVE',
			'ms-author-via': 'DAV'
		}
	});
}

async function propfind(event) {
	const auth = authenticate(event.request);
	if (!auth) return unauthorized();
	const user = auth.user;
	const segments = segmentsOf(event.params);
	const depth = event.request.headers.get('depth') || '1';
	const found = resolvePath(user.id, segments);

	if (!found) {
		if (!segments.length) return new Response('Not found', { status: 404 });
		return new Response('Not found', { status: 404 });
	}

	if (found.row && found.row.kind === 'file') {
		return new Response(multistatus([entry(found.row, join(segments), false)]), {
			status: 207,
			headers: { 'content-type': 'application/xml; charset=utf-8' }
		});
	}

	const collectionRow = found.row || { id: 'root', name: 'TeleDrive', kind: 'folder', created_at: nowIso() };
	const entries = [entry(collectionRow, join(segments), true)];
	if (depth !== '0') {
		const parentId = found.row ? found.row.id : null;
		for (const child of childrenOf(user.id, parentId)) {
			entries.push(entry(child, joinChild(segments, child.name), child.kind === 'folder'));
		}
	}
	return new Response(multistatus(entries), {
		status: 207,
		headers: { 'content-type': 'application/xml; charset=utf-8' }
	});
}

export async function GET(event) {
	const auth = authenticate(event.request);
	if (!auth) return unauthorized();
	const segments = segmentsOf(event.params);
	const found = resolvePath(auth.user.id, segments);
	if (!found || !found.row || found.row.kind !== 'file') return new Response('Not found', { status: 404 });
	const response = await streamFile(event, found.row, { inline: true });
	return response || new Response('Not found', { status: 404 });
}

export async function HEAD(event) {
	const auth = authenticate(event.request);
	if (!auth) return unauthorized();
	const user = auth.user;
	const segments = segmentsOf(event.params);
	const found = resolvePath(user.id, segments);
	if (found?.row?.kind === 'file') {
		const response = await streamFile(event, found.row, { inline: true });
		if (!response) return new Response(null, { status: 404 });
		return new Response(null, { status: response.status, headers: response.headers });
	}
	const name = segments[segments.length - 1];
	const parentSegments = segments.slice(0, -1);
	const parent = resolvePath(user.id, parentSegments);
	const parentId = parent?.row?.kind === 'folder' ? parent.row.id : null;
	if (!name || (parentSegments.length && !parentId)) return new Response(null, { status: 404 });
	const staging = getStaging(user.id, parentId, name);
	if (staging) return incompleteResponse(staging);
	return new Response(null, { status: 404 });
}

function parentKey(parentId) {
	return parentId || '';
}

function getStaging(userId, parentId, name) {
	return (
		db
			.prepare('SELECT * FROM dav_uploads WHERE user_id = ? AND parent_key = ? AND name = ?')
			.get(userId, parentKey(parentId), name) || null
	);
}

function removeStaging(row) {
	if (!row) return;
	db.prepare('DELETE FROM dav_uploads WHERE user_id = ? AND parent_key = ? AND name = ?').run(
		row.user_id,
		row.parent_key,
		row.name
	);
	fs.rmSync(row.temp_path, { force: true });
}

function clearStaging(userId, parentId, name) {
	removeStaging(getStaging(userId, parentId, name));
}

function sweepStaging(userId) {
	const cutoff = new Date(Date.now() - PENDING_TTL_MS).toISOString();
	const rows = db
		.prepare('SELECT * FROM dav_uploads WHERE user_id = ? AND updated_at < ?')
		.all(userId, cutoff);
	for (const row of rows) removeStaging(row);
}

function uploadError(status, message, headers = {}) {
	const err = new Error(message);
	err.status = status;
	err.headers = headers;
	return err;
}

function rangeHeaders(staging) {
	const headers = {
		'X-TeleDrive-Upload-Id': staging.upload_id,
		'X-TeleDrive-Received': String(staging.received),
		'X-TeleDrive-Total': String(staging.total)
	};
	if (staging.received > 0) headers.Range = `bytes=0-${staging.received - 1}`;
	return headers;
}

function incompleteResponse(staging) {
	return new Response(null, { status: 308, headers: rangeHeaders(staging) });
}

function parseContentRange(header) {
	const match = /^bytes\s+(\d+)-(\d+)\/(\d+)$/i.exec(String(header || '').trim());
	if (!match) return null;
	const start = Number(match[1]);
	const end = Number(match[2]);
	const total = Number(match[3]);
	if (
		!Number.isSafeInteger(start) ||
		!Number.isSafeInteger(end) ||
		!Number.isSafeInteger(total) ||
		total <= 0 ||
		start > end ||
		end >= total
	) {
		return null;
	}
	return { start, end, total };
}

async function streamToFile(request, dest, limit) {
	let total = 0;
	const meter = new Transform({
		transform(chunk, _encoding, callback) {
			total += chunk.length;
			if (total > limit) {
				const error = new Error('Upload too large');
				error.tooLarge = true;
				return callback(error);
			}
			callback(null, chunk);
		}
	});
	if (request.body) {
		await pipeline(Readable.fromWeb(request.body), meter, fs.createWriteStream(dest));
	} else {
		fs.writeFileSync(dest, Buffer.alloc(0));
	}
	return total;
}

async function publish(user, { parentId, name, existing }, blob, mime) {
	const stored = await storeBytes(user, blob, { parentId, name, mime });
	if (stored.error) throw uploadError(stored.status || 500, stored.error);
	if (existing && existing.id !== stored.file.id) trashFile(user.id, existing.id);
	if (stored.file.name !== name) renameFile(user.id, stored.file.id, name);
	return stored.file;
}

async function publishEmpty(user, { parentId, name, existing }, mime) {
	const started = initUpload(user.id, { parentId, name, size: 0, mime });
	const empty = blobPath({ idx: 0 }, started.id);
	fs.mkdirSync(empty.replace(/[^/]+$/, ''), { recursive: true });
	fs.writeFileSync(empty, Buffer.alloc(0));
	addPart(started.id, 0, { size: 0, blobPath: empty });
	const done = finalizeUpload({ locals: { user } }, started.id);
	if (done.error) throw uploadError(done.status || 500, done.error);
	if (existing && existing.id !== done.file.id) trashFile(user.id, existing.id);
	if (done.file.name !== name) renameFile(user.id, done.file.id, name);
	return done.file;
}

async function putWhole(event, user, { parentId, name, existing }) {
	const declared = Number(event.request.headers.get('content-length')) || 0;
	if (declared > MAX_FILE_SIZE) {
		return new Response('That file is larger than the server allows', { status: 413 });
	}
	clearStaging(user.id, parentId, name);
	fs.mkdirSync(UPLOAD_DIR, { recursive: true });
	const tempPath = `${UPLOAD_DIR}/dav-whole-${crypto.randomBytes(12).toString('hex')}.tmp`;
	try {
		const bytes = await streamToFile(event.request, tempPath, MAX_FILE_SIZE);
		const mime = event.request.headers.get('content-type') || 'application/octet-stream';
		if (bytes === 0) await publishEmpty(user, { parentId, name, existing }, mime);
		else await publish(user, { parentId, name, existing }, await fs.openAsBlob(tempPath), mime);
		return new Response(null, { status: existing ? 204 : 201 });
	} finally {
		await fs.promises.rm(tempPath, { force: true }).catch(() => {});
	}
}

async function putRange(event, user, { parentId, name, existing }, header) {
	const range = parseContentRange(header);
	if (!range) throw uploadError(400, 'Invalid Content-Range header.');
	const { start, end, total } = range;
	if (total > MAX_FILE_SIZE) return new Response('That file is larger than the server allows', { status: 413 });
	const expected = end - start + 1;
	const declared = Number(event.request.headers.get('content-length')) || 0;
	if (declared && declared !== expected) throw uploadError(400, 'Content-Length does not match Content-Range.');
	sweepStaging(user.id);

	let staging = getStaging(user.id, parentId, name);
	if (start === 0) {
		if (staging) removeStaging(staging);
		fs.mkdirSync(UPLOAD_DIR, { recursive: true });
		const uploadId = crypto.randomBytes(12).toString('hex');
		const tempPath = `${UPLOAD_DIR}/dav-${uploadId}.tmp`;
		fs.writeFileSync(tempPath, Buffer.alloc(0));
		const now = nowIso();
		staging = {
			user_id: user.id,
			parent_key: parentKey(parentId),
			parent_id: parentId ?? null,
			name,
			upload_id: uploadId,
			total,
			received: 0,
			temp_path: tempPath,
			mime: event.request.headers.get('content-type') || 'application/octet-stream',
			updated_at: now
		};
		db.prepare(
			`INSERT INTO dav_uploads
			 (user_id, parent_key, parent_id, name, upload_id, total, received, temp_path, mime, updated_at)
			 VALUES (?,?,?,?,?,?,?,?,?,?)`
		).run(
			user.id,
			staging.parent_key,
			parentId ?? null,
			name,
			uploadId,
			total,
			0,
			tempPath,
			staging.mime,
			now
		);
	} else {
		if (!staging) throw uploadError(409, 'No partial upload to resume.');
		if (Number(staging.total) !== total) {
			throw uploadError(409, 'The total size does not match the partial upload.', rangeHeaders(staging));
		}
		if (start > Number(staging.received)) {
			throw uploadError(409, 'Partial upload is out of order.', rangeHeaders(staging));
		}
	}

	const chunkPath = `${staging.temp_path}.${crypto.randomBytes(6).toString('hex')}.chunk`;
	try {
		const receivedNow = await streamToFile(event.request, chunkPath, expected);
		if (receivedNow !== expected) throw uploadError(400, 'The request body does not match Content-Range.');
		const fd = await fs.promises.open(staging.temp_path, 'r+');
		await fd.close();
		await pipeline(
			fs.createReadStream(chunkPath),
			fs.createWriteStream(staging.temp_path, { flags: 'r+', start })
		);
	} finally {
		await fs.promises.rm(chunkPath, { force: true }).catch(() => {});
	}

	const nextReceived = Math.max(Number(staging.received), end + 1);
	staging.received = nextReceived;
	staging.updated_at = nowIso();
	db.prepare(
		'UPDATE dav_uploads SET received = ?, updated_at = ? WHERE user_id = ? AND parent_key = ? AND name = ?'
	).run(nextReceived, staging.updated_at, user.id, staging.parent_key, staging.name);

	if (end + 1 < total) return incompleteResponse(staging);

	if (nextReceived !== total) return incompleteResponse(staging);
	const freshExisting = byName(user.id, parentId, name);
	const blob = await fs.openAsBlob(staging.temp_path);
	await publish(user, { parentId, name, existing: freshExisting || existing }, blob, staging.mime);
	removeStaging(staging);
	return new Response(null, { status: freshExisting || existing ? 204 : 201 });
}

export async function PUT(event) {
	const auth = authenticate(event.request);
	if (!auth) return unauthorized();
	const user = auth.user;
	const segments = segmentsOf(event.params);
	if (!segments.length) return new Response('Cannot write the root', { status: 409 });
	const name = segments[segments.length - 1];
	const parentSegments = segments.slice(0, -1);
	const parent = resolvePath(user.id, parentSegments);
	const parentId = parent?.row?.kind === 'folder' ? parent.row.id : null;
	if (parentSegments.length && (!parent || parent.row?.kind !== 'folder')) {
		return new Response('Parent collection missing', { status: 409 });
	}

	const existing = byName(user.id, parentId, name);
	const range = event.request.headers.get('content-range');
	try {
		if (range != null) return await putRange(event, user, { parentId, name, existing }, range);
		return await putWhole(event, user, { parentId, name, existing });
	} catch (err) {
		if (err?.tooLarge) return new Response('That file is larger than the server allows', { status: 413 });
		if (err?.status) return new Response(err.message, { status: err.status, headers: err.headers || {} });
		return new Response('Upload failed', { status: 500 });
	}
}

async function mkcol(event) {
	const auth = authenticate(event.request);
	if (!auth) return unauthorized();
	const user = auth.user;
	const segments = segmentsOf(event.params);
	if (!segments.length) return new Response(null, { status: 405 });
	const name = segments[segments.length - 1];
	const parent = resolvePath(user.id, segments.slice(0, -1));
	const parentId = parent?.row?.kind === 'folder' ? parent.row.id : null;
	if (segments.length > 1 && !parentId) return new Response('Parent collection missing', { status: 409 });
	if (byName(user.id, parentId, name)) return new Response(null, { status: 405 });
	const now = nowIso();
	const id = `dav-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
	db.prepare(
		`INSERT INTO files (id, user_id, parent_id, name, kind, size, mime, storage, created_at, updated_at)
		 VALUES (?,?,?,?,'folder',0,NULL,'local',?,?)`
	).run(id, user.id, parentId, name, now, now);
	return new Response(null, { status: 201 });
}

export async function DELETE(event) {
	const auth = authenticate(event.request);
	if (!auth) return unauthorized();
	const segments = segmentsOf(event.params);
	if (!segments.length) return new Response(null, { status: 405 });
	const found = resolvePath(auth.user.id, segments);
	if (!found || !found.row) return new Response('Not found', { status: 404 });
	trashFile(auth.user.id, found.row.id);
	return new Response(null, { status: 204 });
}

async function move(event) {
	const auth = authenticate(event.request);
	if (!auth) return unauthorized();
	const user = auth.user;
	const destination = event.request.headers.get('destination') || '';
	if (!destination) return new Response('Destination header required', { status: 400 });
	const target = decodeURIComponent(new URL(destination, 'http://local').pathname).replace(/^\/dav\/?/, '');
	const targetSegments = target.split('/').filter(Boolean);
	if (!targetSegments.length) return new Response('Cannot move to the root', { status: 409 });
	const found = resolvePath(user.id, segmentsOf(event.params));
	if (!found || !found.row) return new Response('Not found', { status: 404 });

	const newName = targetSegments[targetSegments.length - 1];
	const targetParent = resolvePath(user.id, targetSegments.slice(0, -1));
	const targetParentId = targetParent?.row?.kind === 'folder' ? targetParent.row.id : null;
	if (found.row.kind === 'file') renameFile(user.id, found.row.id, newName);
	moveFile(user.id, found.row.id, targetParentId);
	return new Response(null, { status: 201 });
}

export async function fallback(event) {
	switch (event.request.method) {
		case 'PROPFIND':
			return propfind(event);
		case 'MKCOL':
			return mkcol(event);
		case 'MOVE':
			return move(event);
		default:
			return new Response('Method not allowed', {
				status: 405,
				headers: { Allow: 'OPTIONS, GET, HEAD, PUT, DELETE, PROPFIND, MKCOL, MOVE' }
			});
	}
}

export const trailingSlash = 'ignore';
