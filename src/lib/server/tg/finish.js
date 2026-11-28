import { upsertUser, createSession, rememberAccount, SESSION_COOKIE, MAX_AGE, banState } from '../auth.js';
import { saveAccount } from './store.js';
import { seal } from './crypto.js';
import { TgError } from './errors.js';
import { bump } from '../metrics.js';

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
	if (banState(userId).banned) {
		throw new TgError('This account is suspended.', { status: 403, code: 'suspended' });
	}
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
		maxAge: MAX_AGE,
		expires
	});
	return userId;
}
