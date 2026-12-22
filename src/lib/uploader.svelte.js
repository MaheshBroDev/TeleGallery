import { toasts } from './toast.svelte.js';
import { humanError } from './drive.svelte.js';

let seq = 0;
const sources = new Map();
const paused = new Set();
const waiters = new Map();
const STORAGE_KEY = 'teledrive.pending.uploads';
const FINGERPRINT_BYTES = 1024 * 1024;

async function fingerprintOf(file) {
	try {
		const buffer = await file.slice(0, Math.min(file.size, FINGERPRINT_BYTES)).arrayBuffer();
		const digest = await crypto.subtle.digest('SHA-256', buffer);
		return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
	} catch {
		return null;
	}
}

function readPending() {
	if (typeof localStorage === 'undefined') return [];
	try {
		const raw = localStorage.getItem(STORAGE_KEY);
		const list = raw ? JSON.parse(raw) : [];
		return Array.isArray(list) ? list.filter((entry) => entry && entry.fileId && entry.name) : [];
	} catch {
		return [];
	}
}

function writePending(list) {
	if (typeof localStorage === 'undefined') return;
	try {
		localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
	} catch {
	}
}

class Uploader {
	items = $state([]);
	pending = $state([]);
	open = $state(false);
	#onComplete = null;
	#restored = false;

	get active() {
		return this.items.filter((item) => item.status === 'uploading' || item.status === 'queued').length;
	}
	get pausedCount() {
		return this.items.filter((item) => item.status === 'paused').length;
	}
	get totalProgress() {
		const total = this.items.reduce((sum, item) => sum + item.size, 0);
		const loaded = this.items.reduce((sum, item) => sum + item.loaded, 0);
		return total ? Math.round((loaded / total) * 100) : 0;
	}
	get hasWork() {
		return this.items.length > 0 || this.pending.length > 0;
	}

	onComplete(fn) {
		this.#onComplete = fn;
	}

	async restore() {
		if (this.#restored) return;
		this.#restored = true;

		const local = readPending();
		const byId = new Map(local.map((entry) => [entry.fileId, entry]));
		let server = null;
		try {
			const res = await fetch('/api/upload/pending');
			if (res.ok) {
				const body = await res.json();
				server = Array.isArray(body.uploads) ? body.uploads : [];
			}
		} catch {
		}

		if (server) {
			this.pending = server.map((row) => {
				const remembered = byId.get(row.id);
				return {
					fileId: row.id,
					name: row.name,
					size: row.size,
					parentId: row.parentId ?? null,
					lastModified: remembered?.lastModified ?? null,
					sourceName: remembered?.sourceName ?? row.name,
					fingerprint: remembered?.fingerprint ?? row.fingerprint ?? null,
					totalParts: row.totalParts,
					received: row.received
				};
			});
		} else {
			this.pending = local;
		}
		writePending(this.pending);
	}

	clearFinished() {
		for (const item of this.items) {
			if (item.status !== 'uploading' && item.status !== 'queued' && item.status !== 'paused') {
				sources.delete(item.id);
			}
		}
		this.items = this.items.filter(
			(item) => item.status === 'uploading' || item.status === 'queued' || item.status === 'paused'
		);
		if (!this.hasWork) this.open = false;
	}

	async add(fileList, parentId = null) {
		const files = Array.from(fileList || []);
		if (!files.length) return;

		const batch = files.map((file) => {
			const id = ++seq;
			sources.set(id, file);
			return { id, name: file.name, size: file.size, loaded: 0, status: 'queued', error: '' };
		});
		this.items = [...this.items, ...batch];
		this.open = true;

		for (const item of batch) {
			await this.#uploadOne(item, parentId);
		}
		if (this.items.every((item) => item.status === 'done' || item.status === 'error')) this.#onComplete?.();
	}

	async resumeWithFile(file, entry) {
		if (!file || !entry) return;
		if (file.size !== entry.size) {
			toasts.error(`Choose the same ${entry.name} (${entry.size} bytes) to resume.`);
			return;
		}

		let status;
		try {
			const res = await fetch(`/api/upload/status?fileId=${encodeURIComponent(entry.fileId)}`);
			status = await res.json().catch(() => ({}));
			if (!res.ok) {
				this.#dropPending(entry.fileId);
				toasts.error(status.error || 'That pending upload is gone. Upload the file again.');
				return;
			}
		} catch {
			toasts.error('Could not reach the drive to resume.');
			return;
		}

		const expected = status.fingerprint || entry.fingerprint;
		if (expected) {
			const actual = await fingerprintOf(file);
			if (!actual || actual !== expected) {
				toasts.error('That is a different file. Choose the original file to resume.');
				return;
			}
		} else if (!entry.lastModified || file.lastModified !== entry.lastModified) {
			toasts.error('That file has no fingerprint and does not match the original. Choose the original file.');
			return;
		}

		const have = new Set((status.parts || []).map((part) => part.index));
		const loaded = (status.parts || []).reduce((sum, part) => sum + part.size, 0);
		const id = ++seq;
		sources.set(id, file);
		const item = {
			id,
			fileId: entry.fileId,
			name: status.name || entry.name,
			size: status.size ?? entry.size,
			loaded,
			status: 'uploading',
			error: ''
		};
		this.items = [...this.items, item];
		this.open = true;
		await this.#uploadOne(item, entry.parentId, {
			fileId: entry.fileId,
			chunkSize: status.chunkSize,
			totalParts: status.totalParts,
			have
		});
		if (this.items.every((current) => current.status === 'done' || current.status === 'error')) {
			this.#onComplete?.();
		}
	}

	pause(id) {
		const item = this.items.find((current) => current.id === id);
		if (!item || (item.status !== 'uploading' && item.status !== 'queued')) return;
		paused.add(id);
		this.items = this.items.map((current) => (current.id === id ? { ...current, status: 'paused' } : current));
	}

	resume(id) {
		const item = this.items.find((current) => current.id === id);
		if (!item || item.status !== 'paused') return;
		paused.delete(id);
		const wake = waiters.get(id);
		waiters.delete(id);
		this.items = this.items.map((item) => (item.id === id ? { ...item, status: 'uploading' } : item));
		wake?.();
	}

	async discard(entry) {
		let body;
		try {
			const res = await fetch('/api/upload/abort', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ fileId: entry.fileId })
			});
			body = await res.json().catch(() => ({}));
			if (!res.ok) {
				toasts.error(body.error || 'Could not discard that upload.');
				return;
			}
		} catch {
			toasts.error('Could not reach the drive to discard that upload.');
			return;
		}
		this.#dropPending(entry.fileId);
		toasts.success('Pending upload discarded');
	}

	async #uploadOne(item, parentId, { fileId = null, chunkSize = null, totalParts = null, have = new Set() } = {}) {
		const file = sources.get(item.id);
		const patch = (data) => {
			this.items = this.items.map((current) => (current.id === item.id ? { ...current, ...data } : current));
		};
		if (!file) {
			patch({ status: 'error', error: 'That file is no longer in this tab. Resume it instead.' });
			return;
		}

		try {
			patch({ status: 'uploading' });
			let target = fileId;
			let size = chunkSize;
			let total = totalParts;
			let received = have.size;

			if (!target) {
				const fingerprint = await fingerprintOf(file);
				const initRes = await fetch('/api/upload/init', {
					method: 'POST',
					headers: { 'content-type': 'application/json' },
					body: JSON.stringify({
						name: item.name,
						size: item.size,
						mime: file.type || 'application/octet-stream',
						parentId,
						fingerprint
					})
				});
				const init = await initRes.json();
				if (!initRes.ok) throw new Error(humanError(initRes.status, init.error));

				target = init.id;
				size = init.chunkSize;
				total = Math.max(1, Math.ceil(item.size / size));
				patch({ fileId: target, name: init.name });
				this.#savePending({
					fileId: target,
					name: init.name,
					size: item.size,
					parentId,
					lastModified: file.lastModified,
					sourceName: file.name,
					fingerprint,
					totalParts: total,
					received: 0
				});
			}

			for (let index = 0; index < total; index++) {
				if (have.has(index)) continue;
				await this.#gate(item.id);
				const start = index * size;
				const blob = file.slice(start, Math.min(start + size, item.size));
				await this.#sendChunkWithRetry(target, index, blob, (sent) => patch({ loaded: start + sent }));
				received += 1;
				patch({ loaded: Math.min(item.size, start + blob.size) });
				this.#touchPending(target, { received });
			}

			const finishRes = await fetch('/api/upload/finish', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ fileId: target })
			});
			const done = await finishRes.json();
			if (!finishRes.ok) throw new Error(humanError(finishRes.status, done.error));

			this.#dropPending(target);
			patch({ status: 'done', loaded: item.size, fileId: target, name: done.file?.name || item.name });
			toasts.success(`${done.file?.name || item.name} uploaded`);
		} catch (err) {
			patch({ status: 'error', error: err.message || 'Upload failed' });
			if (fileId) this.#touchPending(fileId, { error: err.message || 'Upload failed' });
			toasts.error(`${item.name}: ${err.message || 'Upload failed'}`);
		}
	}

	async #gate(id) {
		while (paused.has(id)) {
			await new Promise((resolve) => waiters.set(id, resolve));
		}
	}

	async #sendChunkWithRetry(fileId, index, blob, onProgress) {
		let last;
		for (let attempt = 0; attempt < 3; attempt++) {
			try {
				return await this.#sendChunk(fileId, index, blob, onProgress);
			} catch (err) {
				last = err;
				if (!err.retryable || attempt === 2) throw err;
				await new Promise((resolve) => setTimeout(resolve, 400 * 2 ** attempt));
			}
		}
		throw last;
	}

	#sendChunk(fileId, index, blob, onProgress) {
		return new Promise((resolve, reject) => {
			const xhr = new XMLHttpRequest();
			xhr.open('POST', `/api/upload/chunk?fileId=${fileId}&index=${index}`);
			xhr.setRequestHeader('content-type', 'application/octet-stream');
			xhr.upload.onprogress = (event) => event.lengthComputable && onProgress(event.loaded);
			xhr.onload = () => {
				if (xhr.status >= 200 && xhr.status < 300) return resolve();
				let message = '';
				try {
					message = JSON.parse(xhr.responseText).error || '';
				} catch {
					/* the response was not ours to read */
				}
				const retryable =
					xhr.status >= 500 || xhr.status === 408 || xhr.status === 429 || xhr.status === 499;
				reject(Object.assign(new Error(humanError(xhr.status, message)), { retryable }));
			};
			xhr.onerror = () =>
				reject(Object.assign(new Error('The connection dropped. Trying again.'), { retryable: true }));
			xhr.send(blob);
		});
	}

	#savePending(entry) {
		const list = this.pending.filter((item) => item.fileId !== entry.fileId);
		list.unshift(entry);
		this.pending = list;
		writePending(list);
	}

	#touchPending(fileId, patch) {
		this.pending = this.pending.map((entry) =>
			entry.fileId === fileId ? { ...entry, ...patch } : entry
		);
		writePending(this.pending);
	}

	#dropPending(fileId) {
		this.pending = this.pending.filter((entry) => entry.fileId !== fileId);
		writePending(this.pending);
	}
}

export const uploader = new Uploader();
