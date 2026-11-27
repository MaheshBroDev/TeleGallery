import { upsertUser, createSession, rememberAccount, SESSION_COOKIE, MAX_AGE } from '../auth.js';
import { saveAccount } from './store.js';
import { seal } from './crypto.js';

export function finishSignIn(event, { provider, phone, session: sessionString, profile }) {
	const displayName = String(profile?.displayName || 'Telegram user').trim();
	const [firstName, ...rest] = displayName.split(/\s+/);
	const userId = upsertUser({
		tgId: `tg:${provider}:${profile?.tgUserId || phone}`,
		username: profile?.username ?? null,
		firstName: firstName || null,
		lastName: rest.join(' ') || null,
		photoUrl: null,
		language: null
	});
	saveAccount(userId, {
		provider,
		sessionSealed: seal(sessionString),
		phone,
		profile: { ...profile, displayName }
	});
	const { id, expires } = createSession(userId, {
		userAgent: event.request.headers.get('user-agent'),
		ip: event.getClientAddress?.() ?? null
	});
	rememberAccount(event, id);
	event.cookies.set(SESSION_COOKIE, id, {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		secure: event.url.protocol === 'https:',
		maxAge: MAX_AGE,
		expires
	});
	return userId;
}
