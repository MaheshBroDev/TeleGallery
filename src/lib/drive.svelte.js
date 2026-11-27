import { toasts } from './toast.svelte.js';

/**
 * Shared drive state: the folder currently being viewed, refresh signalling and the
 * state of the small dialogs (new folder / rename / move / preview).
 */
class DriveStore {
	folderId = $state(null);
	refreshKey = $state(0);
	prompt = $state(null);
	preview = $state(null);
	move = $state(null);
	share = $state(null);
	importOpen = $state(false);
	sidebarOpen = $state(false);

	refresh() {
		this.refreshKey++;
	}

	newFolder(parentId = this.folderId) {
		this.prompt = {
			mode: 'create-folder',
			parentId,
			title: 'New folder',
			label: 'Folder name',
			value: '',
			confirmLabel: 'Create'
		};
	}

	rename(file) {
		this.prompt = {
			mode: 'rename',
			file,
			title: 'Rename',
			label: 'New name',
			value: file.name,
			confirmLabel: 'Save'
		};
	}

	openPreview(file) {
		this.preview = file;
	}

	openMove(file) {
		this.move = file;
	}

	openShare(file) {
		this.share = file;
	}
}

export const drive = new DriveStore();

const TECHNICAL = /(?:\bat\s+\S+\.js:\d+|\b(?:errno|ENOSPC|EACCES|EPERM|ECONN|ETIMEDOUT|SQLITE|TELEGRAM_|fetch failed|Failed to fetch|undefined|null)\b|\/api\/|\\n\s+at\s)/i;

/** Turn any failure into a sentence a person can act on. */
export function humanError(status, message) {
	if (status === 401) return 'Your session ended. Sign in again.';
	if (status === 403) return 'You do not have access to that.';
	if (status === 404) return 'That item is no longer here.';
	if (status === 408 || status === 504) return 'That took too long. Try again.';
	if (status === 413) return 'That file is too large to add.';
	if (status === 429) return 'Too many requests just now. Give it a moment.';
	if (status >= 500) return 'Something went wrong on our side. Try again.';
	if (message && typeof message === 'string' && message.length < 140 && !TECHNICAL.test(message)) return message;
	return 'That did not work. Try again.';
}

export async function api(path, options = {}) {
	const res = await fetch(path, {
		...options,
		headers: { 'content-type': 'application/json', ...(options.headers || {}) }
	});
	const data = await res.json().catch(() => ({}));
	if (!res.ok) throw new Error(humanError(res.status, data.error));
	return data;
}

export async function submitPrompt() {
	const p = drive.prompt;
	if (!p) return;
	const value = (p.value || '').trim();
	if (!value) {
		toasts.error('Please enter a name');
		return;
	}
	try {
		if (p.mode === 'create-folder') {
			await api('/api/files', {
				method: 'POST',
				body: JSON.stringify({ parentId: p.parentId ?? null, name: value })
			});
			toasts.success('Folder created');
		} else if (p.mode === 'rename') {
			await api(`/api/files/${p.file.id}`, {
				method: 'PATCH',
				body: JSON.stringify({ name: value })
			});
			toasts.success('Renamed');
		}
		drive.prompt = null;
		drive.refresh();
	} catch (err) {
		toasts.error(err.message);
	}
}
