import { json, requireAdmin, safeJson } from '#lib/server/http.js';
import { setBan } from '#lib/server/admin.js';

export async function PATCH(event) {
	const { user, error } = requireAdmin(event);
	if (error) return error;
	const body = await safeJson(event.request);
	const banned = Boolean(body.banned);
	const reason = banned ? String(body.reason || '').trim() : null;
	if (banned && reason.length < 4) {
		return json({ error: 'Write a short reason so the log explains the suspension.' }, 400);
	}
	const result = setBan(user, event.params.id, { banned, reason });
	if (result.error) return json({ error: result.error }, result.status);
	return json(result);
}
