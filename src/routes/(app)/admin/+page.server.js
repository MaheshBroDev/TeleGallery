import { overview, actions, reviewable, listAudit, listUsers } from '#lib/server/admin.js';

export async function load() {
	return {
		stats: overview(),
		actions: actions(),
		people: reviewable(),
		recent: listAudit({ limit: 8 }),
		people_count: listUsers({}).length
	};
}
