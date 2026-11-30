import { breadcrumbs, getFile, listFolder } from '#lib/server/files.js';
import { listChats } from '#lib/server/tg/store.js';
import { warmChats } from '#lib/server/tg/account.js';

export function load({ locals, url }) {
	const parentId = url.searchParams.get('folder') || null;
	const parent = parentId ? getFile(locals.user.id, parentId) : null;
	const chats = listChats(locals.user.id).filter((chat) => !chat.unavailable);
	warmChats(locals.user.id).catch(() => {});
	const galleries = { chatGalleries: chats.slice(0, 8), chatCount: chats.length };
	if (parentId && !parent) {
		return {
			...galleries,
			notFound: true,
			files: [],
			crumbs: [{ id: null, name: 'My Drive' }],
			parentId: null
		};
	}
	return {
		...galleries,
		files: listFolder(locals.user.id, parentId),
		crumbs: breadcrumbs(locals.user.id, parentId),
		parentId,
		notFound: false
	};
}
