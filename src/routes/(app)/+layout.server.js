import { redirect } from '@sveltejs/kit';
import { countChats, getAccount, savedCount } from '#lib/server/tg/store.js';
import { providerName } from '#lib/server/tg/provider.js';
import { isAdmin } from '#lib/server/admin.js';

export async function load({ locals }) {
	if (!locals.user) redirect(303, '/connect');
	const account = getAccount(locals.user.id);
	if (!account || account.status !== 'ready') redirect(303, '/connect');
	return {
		user: locals.user,
		account: {
			displayName: account.displayName,
			username: account.username,
			fetchedAt: account.fetchedAt,
			provider: account.provider
		},
		provider: providerName(),
		chats: countChats(locals.user.id),
		saved: savedCount(locals.user.id),
		isAdmin: isAdmin(locals.user)
	};
}
