import { json, requireUser, safeJson } from '#lib/server/http.js';
import { setMediaFlags } from '#lib/server/tg/store.js';

export async function PATCH(event) {
	const { user, error } = requireUser(event);
	if (error) return error;
	const body = await safeJson(event.request);
	const item = setMediaFlags(user.id, event.params.chat, event.params.message, {
		favorite: body.favorite,
		important: body.important
	});
	if (!item) return json({ error: 'That file is not in your library any more.' }, 404);
	return json({ item });
}
