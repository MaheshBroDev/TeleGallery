import { TgError } from './errors.js';

const DEMO_CODE = '12345';
const DEMO_PASSWORD = 'demo1234';
const EPOCH = Date.UTC(2026, 8, 1, 12, 0, 0);

const CHATS = [
	{
		chatId: '-1001700000001',
		title: 'Field Notes',
		kind: 'channel',
		username: 'fieldnotes',
		about: 'Photographs and short clips from the archive.',
		count: 140,
		mix: ['image', 'image', 'image', 'video', 'document', 'archive']
	},
	{
		chatId: '-1001700000002',
		title: 'Studio Archive',
		kind: 'channel',
		username: 'studioarchive',
		about: 'Every export we have kept since the move.',
		count: 120,
		mix: ['image', 'video', 'video', 'document', 'image']
	},
	{
		chatId: '-1001700000003',
		title: 'Family',
		kind: 'group',
		username: null,
		about: null,
		count: 90,
		mix: ['image', 'image', 'video', 'image', 'audio']
	},
	{
		chatId: '-1001700000004',
		title: 'Alex Rivera',
		kind: 'user',
		username: 'alexrivera',
		about: null,
		count: 40,
		mix: ['image', 'document', 'video']
	},
	{
		chatId: '-1001700000005',
		title: 'Release Binaries',
		kind: 'channel',
		username: 'releasebinaries',
		about: 'Builds, bundles and checksums.',
		count: 30,
		mix: ['archive', 'archive', 'document'],
		flaky: true
	},
	{
		chatId: '-1001700000006',
		title: 'Music Room',
		kind: 'group',
		username: 'musicroom',
		about: null,
		count: 70,
		mix: ['audio', 'audio', 'audio', 'image']
	},
	{
		chatId: '-1001700000007',
		title: 'Design Crits',
		kind: 'group',
		username: 'designcrits',
		about: null,
		count: 60,
		mix: ['image', 'image', 'video', 'document']
	},
	{
		chatId: '-1001700000008',
		title: 'Saved Messages',
		kind: 'user',
		username: null,
		about: null,
		count: 25,
		mix: ['document', 'image', 'archive', 'audio']
	},
	{
		chatId: '-1001700000009',
		title: 'Old Studio',
		kind: 'group',
		username: 'oldstudio',
		about: null,
		count: 0,
		mix: [],
		unavailable: true,
		unavailableReason: 'This chat is no longer available to you.'
	}
];

const NAMES = {
	image: (n) => `IMG_${String(n).padStart(4, '0')}.jpg`,
	video: (n) => `clip-${String(n).padStart(3, '0')}.mp4`,
	audio: (n) => `track-${String(n).padStart(2, '0')}.mp3`,
	document: (n) => `notes-${String(n).padStart(3, '0')}.pdf`,
	archive: (n) => `bundle-${String(n).padStart(3, '0')}.zip`
};

const MIME = {
	image: 'image/jpeg',
	video: 'video/mp4',
	audio: 'audio/mpeg',
	document: 'application/pdf',
	archive: 'application/zip'
};

const GLYPH = { image: '▣', video: '▶', audio: '♪', document: '▤', archive: '⛁' };

function hash(text) {
	let h = 2166136261;
	for (let i = 0; i < String(text).length; i++) {
		h ^= String(text).charCodeAt(i);
		h = Math.imul(h, 16777619);
	}
	return h >>> 0;
}

function pick(seed, min, max) {
	return min + (hash(String(seed)) % (max - min + 1));
}

function escapeXml(text) {
	return String(text).replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[c]);
}

function thumbFor(chat, item) {
	const hue = (hash(chat.chatId) + item.messageId * 7) % 360;
	const svg =
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 200">` +
		`<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">` +
		`<stop offset="0" stop-color="hsl(${hue} 34% 27%)"/>` +
		`<stop offset="1" stop-color="hsl(${(hue + 42) % 360} 40% 13%)"/>` +
		`</linearGradient></defs>` +
		`<rect width="320" height="200" fill="url(#g)"/>` +
		`<text x="18" y="52" font-family="ui-sans-serif" font-size="30" fill="rgba(255,255,255,0.84)">${GLYPH[item.kind]}</text>` +
		`<text x="18" y="182" font-family="ui-sans-serif" font-size="13" fill="rgba(255,255,255,0.66)">${escapeXml(item.name)}</text>` +
		`</svg>`;
	return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

const cache = new Map();

function itemsFor(chat) {
	if (chat.unavailable) return [];
	if (cache.has(chat.chatId)) return cache.get(chat.chatId);
	const items = [];
	for (let i = 0; i < chat.count; i++) {
		const kind = chat.mix[i % chat.mix.length];
		const messageId = chat.count - i;
		const seed = `${chat.chatId}:${messageId}`;
		const item = {
			messageId,
			kind,
			name: NAMES[kind](messageId),
			mime: MIME[kind],
			size:
				kind === 'video'
					? pick(seed + 's', 8, 180) * 1024 * 1024
					: kind === 'archive'
						? pick(seed + 's', 1, 60) * 1024 * 1024
						: kind === 'audio'
							? pick(seed + 's', 2, 12) * 1024 * 1024
							: pick(seed + 's', 40, 3800) * 1024,
			duration: kind === 'video' ? pick(seed + 'd', 8, 420) : kind === 'audio' ? pick(seed + 'd', 90, 380) : null,
			width: kind === 'image' || kind === 'video' ? pick(seed + 'w', 640, 3840) : null,
			height: kind === 'image' || kind === 'video' ? pick(seed + 'h', 480, 2160) : null,
			postedAt: new Date(EPOCH - i * 3 * 3600 * 1000).toISOString(),
			available: !(chat.flaky && i % 17 === 3),
			thumb: null
		};
		item.thumb = thumbFor(chat, item);
		items.push(item);
	}
	cache.set(chat.chatId, items);
	return items;
}

function profileFor(phone) {
	return {
		tgUserId: `sim-${hash(phone).toString(16)}`,
		username: 'demo_person',
		displayName: 'Demo Person'
	};
}

export async function startLogin({ phone }) {
	const digits = String(phone || '').replace(/[\s()-]/g, '');
	if (!/^\+\d{8,15}$/.test(digits)) {
		throw new TgError('Enter your number with the country code, like +14155550123.');
	}
	return {
		step: 'code',
		state: { phone: digits, phoneCodeHash: `sim-${hash(digits).toString(16)}` },
		hint: `Demo mode: the code is ${DEMO_CODE}.`
	};
}

export async function submitCode({ state, code }) {
	if (String(code || '').trim() !== DEMO_CODE) {
		throw new TgError('That code did not match. Check the code Telegram sent you.');
	}
	if (String(state?.phone || '').endsWith('9')) {
		return { step: 'password', state, hint: `Demo mode: the two-step password is ${DEMO_PASSWORD}.` };
	}
	return { step: 'ready', state: {}, session: `sim:${state.phone}`, profile: profileFor(state.phone) };
}

export async function submitPassword({ state, password }) {
	if (String(password || '') !== DEMO_PASSWORD) {
		throw new TgError('That password did not match. Try again.');
	}
	return { step: 'ready', state: {}, session: `sim:${state?.phone}`, profile: profileFor(state?.phone) };
}

export async function listChats({ onProgress } = {}) {
	const out = [];
	for (let i = 0; i < CHATS.length; i++) {
		const chat = CHATS[i];
		await new Promise((resolve) => setTimeout(resolve, 45));
		const items = itemsFor(chat);
		out.push({
			chatId: chat.chatId,
			title: chat.title,
			kind: chat.kind,
			username: chat.username,
			about: chat.about,
			mediaCount: items.length,
			unavailable: Boolean(chat.unavailable),
			unavailableReason: chat.unavailableReason ?? null,
			lastMessageAt: items[0]?.postedAt ?? null
		});
		onProgress?.({ processed: i + 1, total: CHATS.length });
	}
	return out;
}

export async function listMedia({ chatId, filter = 'all', order = 'desc', offsetId = null, limit = 24 } = {}) {
	const chat = CHATS.find((c) => c.chatId === String(chatId));
	if (!chat) throw new TgError('This chat is not in your list any more.', { status: 404 });
	if (chat.unavailable) {
		throw new TgError(chat.unavailableReason || 'This chat is unavailable.', { status: 409, code: 'unavailable' });
	}
	const all = itemsFor(chat);
	const filtered = filter === 'all' ? all : all.filter((item) => item.kind === filter);
	const ordered = order === 'asc' ? [...filtered].reverse() : filtered;
	let start = 0;
	if (offsetId) {
		const [postedAt, messageId] = String(offsetId).split('~');
		start = ordered.findIndex((item) =>
			order === 'asc'
				? item.postedAt > postedAt || (item.postedAt === postedAt && item.messageId > Number(messageId))
				: item.postedAt < postedAt || (item.postedAt === postedAt && item.messageId < Number(messageId))
		);
	}
	const page = start < 0 ? [] : ordered.slice(start, start + limit);
	const more = start >= 0 && ordered.length > start + page.length;
	const last = page[page.length - 1];
	return {
		items: page,
		nextCursor: more && last ? `${last.postedAt}~${last.messageId}` : null,
		total: filtered.length
	};
}

export async function download() {
	throw new TgError('Downloads open once your own Telegram account is connected.', {
		status: 501,
		code: 'not_available'
	});
}
