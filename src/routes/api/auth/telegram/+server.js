import { upsertUser, createSession, SESSION_COOKIE, rememberAccount, banState } from '#lib/server/auth.js';
import { verifyTelegramAuth } from '#lib/server/telegram.js';
import { record } from '#lib/server/audit.js';
import { json } from '#lib/server/http.js';
import { telegramLoginEnabled } from '#lib/server/config.js';
import { bump } from '#lib/server/metrics.js';

function signIn(event, tgUser) {
	const userId = upsertUser({
		tgId: tgUser.id,
		username: tgUser.username ?? null,
		firstName: tgUser.first_name ?? null,
		lastName: tgUser.last_name ?? null,
		photoUrl: tgUser.photo_url ?? null,
		language: tgUser.language_code ?? null
	});
	if (banState(userId).banned) return false;
	record({
		userId,
		action: 'auth.login',
		detail: 'Telegram login',
		ip: event.getClientAddress?.() ?? null
	});
	const { id, expires } = createSession(userId, {
		userAgent: event.request.headers.get('user-agent'),
		ip: event.getClientAddress?.() ?? null
	});
	rememberAccount(event, id);
	bump('login.complete');
	event.cookies.set(SESSION_COOKIE, id, {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		secure: event.url.protocol === 'https:',
		expires
	});
	return true;
}

function redirectTo(target, extra = '') {
	return new Response(null, { status: 302, headers: { location: target + extra } });
}

/**
 * The Telegram Login Widget redirects the browser here with the signed payload in the
 * query string (data-auth-url). We verify the HMAC against the bot token, then set a cookie.
 */
export async function GET(event) {
	if (!telegramLoginEnabled) {
		return redirectTo('/login', '?error=telegram_not_configured');
	}
	const params = Object.fromEntries(event.url.searchParams);
	const verified = verifyTelegramAuth(params);
	if (!verified) return redirectTo('/login', '?error=invalid_signature');
	if (!signIn(event, verified)) return redirectTo('/login', '?error=suspended');
	const next = event.cookies.get('tg_login_next');
	event.cookies.delete('tg_login_next', { path: '/' });
	return redirectTo(next && next.startsWith('/') && !next.startsWith('//') && !next.includes('\\') ? next : '/drive');
}

/** Same flow for Mini Apps / custom buttons that POST the signed payload as JSON. */
export async function POST(event) {
	if (!telegramLoginEnabled) return json({ error: 'Telegram login is not configured' }, 400);
	let payload = {};
	try {
		payload = await event.request.json();
	} catch {
		return json({ error: 'Invalid payload' }, 400);
	}
	const verified = verifyTelegramAuth(payload);
	if (!verified) return json({ error: 'Invalid Telegram signature' }, 401);
	signIn(event, verified);
	return json({ ok: true });
}
