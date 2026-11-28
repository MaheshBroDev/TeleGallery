import { json } from '#lib/server/http.js';
import { requireUser } from '#lib/server/http.js';
import { revokeToken } from '#lib/server/tokens.js';
import { record } from '#lib/server/audit.js';

export async function DELETE(event) {
	const { user, error } = requireUser(event);
	if (error) return error;
	const done = revokeToken(user.id, event.params.id);
	if (!done) return json({ error: 'That token does not exist.' }, 404);
	record({
		userId: user.id,
		action: 'token.revoke',
		targetId: event.params.id,
		ip: event.getClientAddress?.() ?? null
	});
	return new Response(null, { status: 204 });
}
