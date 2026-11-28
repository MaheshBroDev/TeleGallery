import { db, nowIso } from '#lib/server/db.js';
import { resolveToken } from '#lib/server/tokens.js';
import { initUpload, addPart, blobPath, renameFile, moveFile, trashFile } from '#lib/server/files.js';
import { finalizeUpload } from '#lib/server/upload.js';
import { streamFile } from '#lib/server/download.js';
import { storeBytes } from '#lib/server/apiUpload.js';
import fs from 'node:fs';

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
		.prepare('SELECT * FROM files WHERE user_id = ? AND parent_id IS ? AND deleted_at IS NULL ORDER BY kind DESC, name')
		.all(userId, parentId ?? null);
}

function byName(userId, parentId, name) {
	return db
		.prepare('SELECT * FROM files WHERE user_id = ? AND parent_id IS ? AND deleted_at IS NULL AND name = ?')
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

export const HEAD = GET;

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
	if (existing) trashFile(user.id, existing.id);

	const buffer = Buffer.from(await event.request.arrayBuffer());
	if (!buffer.length) {
		const started = initUpload(user.id, { parentId, name, size: 0, mime: event.request.headers.get('content-type') || 'text/plain' });
		const empty = blobPath({ idx: 0 }, started.id);
		fs.mkdirSync(empty.replace(/[^/]+$/, ''), { recursive: true });
		fs.writeFileSync(empty, Buffer.alloc(0));
		addPart(started.id, 0, { size: 0, blobPath: empty });
		finalizeUpload({ locals: { user } }, started.id);
		return new Response(null, { status: 201 });
	}

	const stored = await storeBytes(user, buffer, {
		parentId,
		name,
		mime: event.request.headers.get('content-type') || 'application/octet-stream'
	});
	if (stored.error) return new Response(stored.error, { status: stored.status || 500 });
	return new Response(null, { status: existing ? 204 : 201 });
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
