import { breadcrumbs, getFile, listFolder } from '#lib/server/files.js';
import { countChats, listChats } from '#lib/server/tg/store.js';
import { warmChats } from '#lib/server/tg/account.js';

export function load({ locals, url }) {
	const parentId = url.searchParams.get('folder') || null;
	const parent = parentId ? getFile(locals.user.id, parentId) : null;
	if (parentId) {
		const crumbs = parent ? breadcrumbs(locals.user.id, parentId) : [{ id: null, name: 'My Drive' }];
		if (!parent) {
			return {
				chatGalleries: [],
				chatCount: 0,
				notFound: true,
				files: [],
				crumbs,
				parentId: null
			};
		}
		return {
			chatGalleries: [],
			chatCount: 0,
			files: listFolder(locals.user.id, parentId),
			crumbs,
			parentId,
			notFound: false
		};
	}
	const chatCount = countChats(locals.user.id);
	const chatGalleries = chatCount ? listChats(locals.user.id, { limit: 8, availableOnly: true }) : [];
	if (chatCount) {
		warmChats(locals.user.id).catch((error) =>
			console.warn('[tg] chat warm failed:', error?.message || error)
		);
	}
	return {
		chatGalleries,
		chatCount,
		files: listFolder(locals.user.id, null),
		crumbs: breadcrumbs(locals.user.id, null),
		parentId: null,
		notFound: false
	};
}
