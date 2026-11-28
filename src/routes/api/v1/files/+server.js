import { json } from '#lib/server/http.js';
import { requireToken } from '#lib/server/apiAuth.js';
import { createFolder, listFolder, search, listStarred, listRecent, listTrash, usage } from '#lib/server/files.js';
import { storeBytes } from '#lib/server/apiUpload.js';
import { record } from '#lib/server/audit.js';

export async function GET(event) {
	const { user, error } = requireToken(event);
	if (error) return error;

	const params = event.url.searchParams;
	const limit = Math.min(500, Math.max(1, Number(params.get('limit')) || 100));

	let files;
	if (params.get('q')) files = search(user.id, params.get('q'));
	else if (params.get('starred') === '1') files = listStarred(user.id);
	else if (params.get('recent') === '1') files = listRecent(user.id, limit);
	else if (params.get('trash') === '1') files = listTrash(user.id);
	else files = listFolder(user.id, params.get('parent') || null);

	return json({ files: files.slice(0, limit), usage: usage(user.id) });
}

const MULTIPART_MAX = 32 * 1024 * 1024;

export async function POST(event) {
	const { user, error } = requireToken(event);
	if (error) return error;
	const type = event.request.headers.get('content-type') || '';

	if (type.includes('multipart/form-data')) {
		const declared = Number(event.request.headers.get('content-length')) || 0;
		if (declared > MULTIPART_MAX) {
			return json(
				{
					error: 'That is too large for one request. Use POST /api/v1/uploads, then PUT each part, then complete.',
					code: 'too_large_for_multipart',
					limit: MULTIPART_MAX
				},
				413
			);
		}
		const form = await event.request.formData();
		const file = form.get('file');
		if (!file || typeof file === 'string') return json({ error: 'Send the file as the "file" field.' }, 400);
		const stored = await storeBytes(user, file, {
			parentId: form.get('parentId') ? String(form.get('parentId')) : null,
			name: form.get('name') ? String(form.get('name')) : file.name,
			mime: file.type
		});
		if (stored.error) return json({ error: stored.error }, stored.status);
		record({
			userId: user.id,
			action: 'upload',
			targetId: stored.file.id,
			targetName: stored.file.name,
			ip: event.getClientAddress?.() ?? null
		});
		return json({ file: stored.file }, 201);
	}

	const body = await event.request.json().catch(() => ({}));
	if (body.kind === 'folder') {
		const folder = createFolder(user.id, body.parentId ?? null, body.name || 'New folder');
		return json({ file: folder }, 201);
	}
	return json({ error: 'Send multipart form data, or JSON with kind: "folder".' }, 400);
}
