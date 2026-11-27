import { json, requireUser } from '#lib/server/http.js';
import { startFetch, getRun } from '#lib/server/tg/jobs.js';

export async function POST(event) {
	const { user, error } = requireUser(event);
	if (error) return error;
	const run = startFetch(user.id);
	return json({ runId: run.id, total: run.total, processed: run.processed });
}

export async function GET(event) {
	const { user, error } = requireUser(event);
	if (error) return error;
	const run = getRun(user.id, event.url.searchParams.get('runId'));
	if (!run) return json({ error: 'That fetch is no longer running.' }, 404);
	return json(run);
}
