import { redirect } from '@sveltejs/kit';
import { getAccount } from '#lib/server/tg/store.js';
import { providerName } from '#lib/server/tg/provider.js';
import { countVisit } from '#lib/server/metrics.js';

export async function load({ locals, request }) {
	if (locals.user) {
		const account = getAccount(locals.user.id);
		if (account && account.status === 'ready') redirect(303, '/chats');
	}
	countVisit('connect.view', request.headers.get('user-agent'));
	return { provider: providerName(), siteName: 'TeleDrive' };
}
