import { json, requireAdmin } from '#lib/server/http.js';
import { listAudit, actions } from '#lib/server/admin.js';

export async function GET(event) {
	const { error } = requireAdmin(event);
	if (error) return error;
	const params = event.url.searchParams;
	return json({
		entries: listAudit({
			action: params.get('action') || '',
			subjectId: params.get('subjectId') || null,
			actorId: params.get('actorId') || null,
			limit: params.get('limit') || 100,
			offset: params.get('offset') || 0
		}),
		actions: actions()
	});
}
