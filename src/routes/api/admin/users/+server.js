import { json, requireAdmin } from '#lib/server/http.js';
import { listUsers } from '#lib/server/admin.js';

export async function GET(event) {
	const { error } = requireAdmin(event);
	if (error) return error;
	const q = event.url.searchParams.get('q') || '';
	const filter = event.url.searchParams.get('filter') || 'all';
	return json({ users: listUsers({ q, filter }) });
}
