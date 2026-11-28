import { getSessionUser, SESSION_COOKIE } from './auth.js';
import { isAdmin } from './admin.js';

/** Resolve the signed-in user for a request, throwing a 401 JSON response when absent. */
export function requireUser(event) {
	const user = getSessionUser(event.cookies.get(SESSION_COOKIE));
	if (!user) {
		return { user: null, error: json({ error: 'Not authenticated' }, 401) };
	}
	if (user.bannedAt) {
		return {
			user: null,
			error: json({ error: 'This account is suspended.', code: 'suspended' }, 403)
		};
	}
	return { user, error: null };
}

export function requireAdmin(event) {
	const { user, error } = requireUser(event);
	if (error) return { user: null, error };
	if (!isAdmin(user)) {
		return { user: null, error: json({ error: 'That page does not exist.' }, 404) };
	}
	return { user, error: null };
}

export function json(data, status = 200, headers = {}) {
	return new Response(JSON.stringify(data), {
		status,
		headers: { 'content-type': 'application/json', ...headers }
	});
}

export function html(body, status = 200) {
	return new Response(body, { status, headers: { 'content-type': 'text/html; charset=utf-8' } });
}

export const safeJson = async (request) => {
	try {
		return await request.json();
	} catch {
		return {};
	}
};
