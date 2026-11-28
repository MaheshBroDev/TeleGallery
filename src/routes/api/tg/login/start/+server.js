import { json, safeJson } from '#lib/server/http.js';
import { getProvider } from '#lib/server/tg/provider.js';
import { saveLogin } from '#lib/server/tg/store.js';
import { describeError } from '#lib/server/tg/errors.js';
import { bump } from '#lib/server/metrics.js';

export async function POST(event) {
	const body = await safeJson(event.request);
	const provider = await getProvider();
	try {
		const started = await provider.startLogin({ phone: body.phone });
		const loginId = saveLogin({
			provider: provider.name,
			phone: started.state.phone,
			step: started.step,
			state: started.state
		});
		bump('login.start');
		return json({ loginId, step: started.step, provider: provider.name, hint: started.hint ?? null });
	} catch (error) {
		const { message, status, code } = describeError(error);
		return json({ error: message, code }, status);
	}
}
