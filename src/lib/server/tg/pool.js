export function createPool({ open, idleMs = 5 * 60 * 1000, max = 24, now = Date.now }) {
	const entries = new Map();
	let opened = 0;
	let closed = 0;

	function close(key, entry) {
		if (entries.get(key) !== entry) return;
		entries.delete(key);
		closed++;
		Promise.resolve(entry.client?.disconnect?.()).catch(() => {});
	}

	function schedule(key, entry) {
		clearTimeout(entry.timer);
		entry.timer = setTimeout(() => {
			if (entries.get(key) === entry && entry.refs === 0) close(key, entry);
		}, idleMs);
		entry.timer.unref?.();
	}

	async function acquire(session = '') {
		const key = String(session || '');
		const existing = entries.get(key);
		if (existing) {
			existing.refs++;
			existing.last = now();
			clearTimeout(existing.timer);
			existing.timer = null;
			return existing.client;
		}
		const client = await open(key);
		opened++;
		entries.set(key, { client, refs: 1, last: now(), timer: null });
		while (entries.size > max) {
			const victim = [...entries]
				.filter(([, entry]) => entry.refs === 0)
				.sort((a, b) => a[1].last - b[1].last)[0];
			if (!victim) break;
			close(victim[0], victim[1]);
		}
		return client;
	}

	function release(client) {
		for (const [key, entry] of entries) {
			if (entry.client !== client) continue;
			entry.refs = Math.max(0, entry.refs - 1);
			entry.last = now();
			if (entry.refs === 0) schedule(key, entry);
			return;
		}
		Promise.resolve(client?.disconnect?.()).catch(() => {});
	}

	async function withClient(session, fn) {
		const client = await acquire(session);
		try {
			return await fn(client);
		} finally {
			release(client);
		}
	}

	return {
		acquire,
		release,
		withClient,
		size: () => entries.size,
		stats: () => ({ size: entries.size, opened, closed })
	};
}
