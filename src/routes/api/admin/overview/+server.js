import { json, requireAdmin } from '#lib/server/http.js';
import { overview, actions, reviewable, listUsers } from '#lib/server/admin.js';

export async function GET(event) {
	const { error } = requireAdmin(event);
	if (error) return error;
	return json({
		stats: overview(),
		actions: actions(),
		people: reviewable(),
		recent: listUsers({ filter: 'all' }).slice(0, 6)
	});
}
