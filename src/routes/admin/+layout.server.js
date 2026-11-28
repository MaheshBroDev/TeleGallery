import { error, redirect } from '@sveltejs/kit';
import { isAdmin } from '#lib/server/admin.js';

export async function load({ locals }) {
	if (!locals.user) redirect(303, '/connect');
	if (!isAdmin(locals.user)) error(404, 'Not found');
	return { admin: { name: locals.user.firstName || locals.user.username || 'Admin' } };
}
