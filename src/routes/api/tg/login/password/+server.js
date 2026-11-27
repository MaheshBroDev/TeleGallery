import { json, safeJson } from '#lib/server/http.js';
import { getProviderByName } from '#lib/server/tg/provider.js';
import { getLogin, updateLogin, clearLogin } from '#lib/server/tg/store.js';
import { finishSignIn } from '#lib/server/tg/finish.js';
import { describeError } from '#lib/server/tg/errors.js';

export async function POST(event) {
	const body = await safeJson(event.request);
	const login = getLogin(body.loginId);
	if (!login) return json({ error: 'That sign-in expired. Start again.' }, 410);
	const provider = await getProviderByName(login.provider);
	try {
		const result = await provider.submitPassword({ state: login.state, password: body.password });
		if (result.step === 'ready') {
			finishSignIn(event, {
				provider: login.provider,
				phone: login.phone,
				session: result.session,
				profile: result.profile
			});
			clearLogin(login.id);
			return json({ step: 'ready', redirect: '/chats' });
		}
		updateLogin(login.id, { step: result.step, state: result.state });
		return json({ step: result.step, hint: result.hint ?? null });
	} catch (error) {
		const { message, status, code } = describeError(error);
		return json({ error: message, code }, status);
	}
}
