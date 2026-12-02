import crypto from 'node:crypto';
import { accountContext } from './account.js';
import { replaceChats, markFetched, markAccount } from './store.js';

const runs = new Map();
const RUN_TTL = 10 * 60 * 1000;

export function startFetch(userId) {
	const id = crypto.randomBytes(8).toString('hex');
	const run = { id, userId, done: false, error: null, processed: 0, total: 0, chats: 0, startedAt: Date.now() };
	runs.set(id, run);
	for (const [key, value] of runs) {
		if (Date.now() - value.startedAt > RUN_TTL) runs.delete(key);
	}
	(async () => {
		try {
			const { session, provider } = await accountContext(userId);
			const chats = await provider.listChats({
				session,
				onProgress: ({ processed, total }) => {
					run.processed = processed;
					run.total = total;
				}
			});
			// The gramjs dialog scan caps at 200; at the cap, absence is not proof a chat was left.
			replaceChats(userId, chats, { prune: chats.length < 200 });
			markFetched(userId);
			run.chats = chats.length;
			run.done = true;
		} catch (error) {
			run.error = error?.message || 'That did not finish. Try again.';
			run.done = true;
			markAccount(userId, { status: 'ready', lastError: run.error });
		}
	})();
	return run;
}

export function getRun(userId, id) {
	const run = runs.get(id);
	if (!run || run.userId !== userId) return null;
	return {
		id: run.id,
		done: run.done,
		error: run.error,
		processed: run.processed,
		total: run.total,
		chats: run.chats
	};
}
