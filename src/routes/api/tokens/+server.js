import { json } from '#lib/server/http.js';
import { requireUser } from '#lib/server/http.js';
import { createToken, listTokens } from '#lib/server/tokens.js';
import { record } from '#lib/server/audit.js';

export async function GET(event) {
	const { user, error } = requireUser(event);
	if (error) return error;
	return json({ tokens: listTokens(user.id) });
}

export async function POST(event) {
	const { user, error } = requireUser(event);
	if (error) return error;
	const body = await event.request.json().catch(() => ({}));
	const created = createToken(user.id, body.name);
	record({
		userId: user.id,
		action: 'token.create',
		targetId: created.id,
		targetName: created.name,
		ip: event.getClientAddress?.() ?? null
	});
	return json({ token: created.token, id: created.id, name: created.name, prefix: created.prefix }, 201);
}
