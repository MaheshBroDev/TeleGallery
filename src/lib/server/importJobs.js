import crypto from 'node:crypto';
import { db, nowIso } from './db.js';
import { CHUNK_SIZE, STORAGE_CHAT_ID } from './config.js';
import { importFromLink } from './imports.js';
import { copyMessage } from './telegram.js';
import { remoteUploadFromUrl } from './remote.js';

function jobShape(row) {
	if (!row) return null;
	return {
		id: row.id,
		kind: row.kind,
		source: row.source,
		chatId: row.chat_id,
		parentId: row.parent_id,
		name: row.name,
		status: row.status,
		fileId: row.file_id,
		duplicate: Boolean(row.duplicate),
		error: row.error,
		size: row.size,
		totalParts: row.total_parts,
		receivedParts: row.received_parts,
		createdAt: row.created_at,
		updatedAt: row.updated_at
	};
}

export function createImportJob({ userId, kind, source, chatId = null, parentId = null, name = null }) {
	if (kind !== 'telegram' && kind !== 'url') throw new Error('Unsupported import kind.');
	const id = crypto.randomBytes(12).toString('hex');
	const now = nowIso();
	db.prepare(
		`INSERT INTO import_jobs
		 (id, user_id, kind, source, chat_id, parent_id, name, status, created_at, updated_at)
		 VALUES (?,?,?,?,?,?,?,'queued',?,?)`
	).run(
		id,
		userId,
		kind,
		String(source),
		chatId == null ? null : String(chatId),
		parentId == null ? null : String(parentId),
		name == null ? null : String(name),
		now,
		now
	);
	return getImportJob(userId, id);
}

export function getImportJob(userId, id) {
	return jobShape(
		db.prepare('SELECT * FROM import_jobs WHERE id = ? AND user_id = ?').get(id, userId)
	);
}

export function listImportJobs(userId, { limit = 50, status = null } = {}) {
	const capped = Math.min(100, Math.max(1, Number(limit) || 50));
	const rows = status
		? db
				.prepare('SELECT * FROM import_jobs WHERE user_id = ? AND status = ? ORDER BY created_at DESC LIMIT ?')
				.all(userId, status, capped)
		: db
				.prepare('SELECT * FROM import_jobs WHERE user_id = ? ORDER BY created_at DESC LIMIT ?')
				.all(userId, capped);
	return rows.map(jobShape);
}

function finishJob(id, patch) {
	const now = nowIso();
	const current = db.prepare('SELECT * FROM import_jobs WHERE id = ?').get(id);
	if (!current) return null;
	db.prepare(
		`UPDATE import_jobs SET status = ?, file_id = ?, duplicate = ?, error = NULL,
		 size = ?, total_parts = ?, received_parts = ?, updated_at = ? WHERE id = ?`
	).run(
		'info' in patch ? patch.status : 'done',
		patch.fileId ?? current.file_id,
		patch.duplicate ? 1 : 0,
		patch.size ?? current.size,
		patch.totalParts ?? current.total_parts,
		patch.receivedParts ?? current.received_parts,
		now,
		id
	);
	return jobShape(db.prepare('SELECT * FROM import_jobs WHERE id = ?').get(id));
}

export async function processImportJob(jobId, deps = {}) {
	const row = db.prepare('SELECT * FROM import_jobs WHERE id = ?').get(jobId);
	if (!row) return null;
	if (row.status !== 'queued') return jobShape(row);
	const claimed = db
		.prepare("UPDATE import_jobs SET status = 'running', error = NULL, updated_at = ? WHERE id = ? AND status = 'queued'")
		.run(nowIso(), jobId);
	if (!claimed.changes) return jobShape(db.prepare('SELECT * FROM import_jobs WHERE id = ?').get(jobId));

	try {
		if (row.kind === 'telegram') {
			const owner = db.prepare('SELECT tg_id FROM users WHERE id = ?').get(row.user_id);
			const destination = row.chat_id || STORAGE_CHAT_ID || owner?.tg_id;
			if (!destination) throw new Error('Choose a destination chat first.');
			const importLink = deps.importFromLink || importFromLink;
			const copy =
				deps.copy ||
				(({ fromChatId, messageId, toChatId }) => copyMessage({ fromChatId, messageId, toChatId }));
			const result = await importLink({
				userId: row.user_id,
				link: row.source,
				destination: { chatId: destination },
				copy
			});
			return finishJob(jobId, {
				status: 'done',
				fileId: result.file.id,
				duplicate: result.duplicate,
				size: result.file.size,
				totalParts: 1,
				receivedParts: 1
			});
		}

		const remote = deps.remoteUploadFromUrl || remoteUploadFromUrl;
		const result = await remote({
			userId: row.user_id,
			url: row.source,
			parentId: row.parent_id,
			name: row.name,
			validate: deps.validate,
			fetchImpl: deps.fetchImpl,
			onProgress: async (part) => {
				const size = Number(part.size) || 0;
				const totalParts = Number(part.totalParts) || Math.max(1, Math.ceil(size / CHUNK_SIZE));
				db.prepare(
					'UPDATE import_jobs SET size = ?, total_parts = ?, received_parts = ?, updated_at = ? WHERE id = ?'
				).run(size, totalParts, Number(part.receivedParts) || 0, nowIso(), jobId);
			}
		});
		const size = Number(result.file.size) || 0;
		const totalParts = Math.max(1, Math.ceil(size / CHUNK_SIZE));
		return finishJob(jobId, {
			status: 'done',
			fileId: result.file.id,
			duplicate: false,
			size,
			totalParts,
			receivedParts: totalParts
		});
	} catch (err) {
		db.prepare("UPDATE import_jobs SET status = 'error', error = ?, updated_at = ? WHERE id = ?").run(
			String(err?.message || err),
			nowIso(),
			jobId
		);
		return jobShape(db.prepare('SELECT * FROM import_jobs WHERE id = ?').get(jobId));
	}
}

export function scheduleImportJob(jobId, deps = {}) {
	setImmediate(() => {
		processImportJob(jobId, deps).catch((err) => {
			console.error('[import-job]', err);
		});
	});
}
