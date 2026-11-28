import { error } from '@sveltejs/kit';
import { isAdmin } from '#lib/server/admin.js';

export async function load({ locals }) {
	if (!isAdmin(locals.user)) error(404, 'Not found');
	return { adminName: locals.user.firstName || locals.user.username || 'Admin' };
}
