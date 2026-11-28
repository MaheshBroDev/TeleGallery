import { json } from './http.js';
import { resolveToken } from './tokens.js';

export function bearerOf(request) {
	const header = request.headers.get('authorization') || '';
	const match = /^Bearer\s+(.+)$/i.exec(header.trim());
	if (match) return match[1].trim();
	return request.headers.get('x-api-key');
}

export function requireToken(event) {
	const raw = bearerOf(event.request);
	if (!raw) {
		return {
			user: null,
			error: json({ error: 'This endpoint needs an API token.', code: 'no_token' }, 401, {
				'www-authenticate': 'Bearer realm="TeleDrive API"'
			})
		};
	}
	const found = resolveToken(raw);
	if (!found) {
		return { user: null, error: json({ error: 'That API token is not valid.', code: 'bad_token' }, 401) };
	}
	if (found.user.bannedAt) {
		return { user: null, error: json({ error: 'This account is suspended.', code: 'suspended' }, 403) };
	}
	event.locals.user = found.user;
	return { user: found.user, error: null };
}
