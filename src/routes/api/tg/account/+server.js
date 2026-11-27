import { json, requireUser } from '#lib/server/http.js';
import { getAccount, listChats, savedCount } from '#lib/server/tg/store.js';
import { providerName } from '#lib/server/tg/provider.js';

export async function GET(event) {
	const { user, error } = requireUser(event);
	if (error) return error;
	const account = getAccount(user.id);
	return json({
		provider: providerName(),
		connected: Boolean(account && account.status === 'ready'),
		account: account
			? {
					displayName: account.displayName,
					username: account.username,
					phone: account.phone,
					provider: account.provider,
					fetchedAt: account.fetchedAt
				}
			: null,
		chats: listChats(user.id).length,
		saved: savedCount(user.id)
	});
}
