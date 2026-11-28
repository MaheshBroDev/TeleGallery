import { redirect } from '@sveltejs/kit';
import { countVisit } from '#lib/server/metrics.js';

export function load({ locals, request }) {
	if (locals.user) throw redirect(303, '/drive');
	countVisit('landing.view', request.headers.get('user-agent'));
	return {};
}
