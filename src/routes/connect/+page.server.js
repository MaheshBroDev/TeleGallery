import { redirect } from '@sveltejs/kit';
import { getAccount } from '#lib/server/tg/store.js';
import { providerName } from '#lib/server/tg/provider.js';

export async function load({ locals }) {
	if (locals.user) {
		const account = getAccount(locals.user.id);
		if (account && account.status === 'ready') redirect(303, '/chats');
	}
	return { provider: providerName(), siteName: 'TeleDrive' };
}
