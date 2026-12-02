import { kindOf } from './provider.js';

export function chatKind(entity) {
	if (entity?.className === 'Channel' || entity?.className === 'ChannelForbidden') {
		return entity.megagroup ? 'group' : 'channel';
	}
	if (entity?.className === 'Chat' || entity?.className === 'ChatForbidden') return 'group';
	if (entity?.className === 'User') return 'user';
	return 'channel';
}

export function mediaFilter(Api, filter) {
	if (filter === 'image') return new Api.InputMessagesFilterPhotos();
	if (filter === 'video') return new Api.InputMessagesFilterVideo();
	if (filter === 'audio') return new Api.InputMessagesFilterMusic();
	if (filter === 'document' || filter === 'archive') return new Api.InputMessagesFilterDocument();
	return undefined;
}

export function mediaOf(message, Api) {
	const media = message?.media;
	if (!media || media.className === 'MessageMediaWebPage' || media.className === 'MessageMediaEmpty') return null;
	const doc = media.document;
	const photo = media.photo;
	const name =
		doc?.attributes?.find((a) => a.className === 'DocumentAttributeFilename')?.fileName ||
		(photo ? `photo-${message.id}.jpg` : `file-${message.id}`);
	const mime = doc?.mimeType || (photo ? 'image/jpeg' : 'application/octet-stream');
	const size = Number(doc?.size || 0);
	const videoAttr = doc?.attributes?.find((a) => a.className === 'DocumentAttributeVideo');
	const audioAttr = doc?.attributes?.find((a) => a.className === 'DocumentAttributeAudio');
	return {
		messageId: message.id,
		kind: kindOf(mime, name),
		name,
		mime,
		size,
		duration: videoAttr?.duration ?? audioAttr?.duration ?? null,
		width: videoAttr?.w ?? null,
		height: videoAttr?.h ?? null,
		postedAt: new Date((message.date || 0) * 1000).toISOString(),
		available: true,
		hasThumb: Boolean(doc?.thumbs?.length || photo?.sizes?.length)
	};
}

export function pickThumb(media) {
	const sizes = [...(media?.document?.thumbs || []), ...(media?.photo?.sizes || [])];
	const measured = sizes.filter((s) => Number(s?.w) > 0 && Number(s?.h) > 0);
	if (!measured.length) return sizes[0] || null;
	const small = measured.filter((s) => Math.max(s.w, s.h) <= 320);
	const candidates = small.length ? small : measured;
	return candidates.sort((a, b) => b.w * b.h - a.w * a.h)[0];
}
