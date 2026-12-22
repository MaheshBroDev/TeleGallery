import { json } from '#lib/server/http.js';
import { requireToken } from '#lib/server/apiAuth.js';
import { createImportJob, listImportJobs, scheduleImportJob } from '#lib/server/importJobs.js';
import { parseRemoteUrl } from '#lib/server/remote.js';
import { parseTelegramLink } from '#lib/server/links.js';
import { STORAGE_CHAT_ID, telegramEnabled } from '#lib/server/config.js';
import { record } from '#lib/server/audit.js';

export async function GET(event) {
	const { user, error } = requireToken(event);
	if (error) return error;
	const params = event.url.searchParams;
	const jobs = listImportJobs(user.id, {
		limit: Number(params.get('limit')) || 50,
		status: params.get('status') || null
	});
	return json({ jobs });
}

export async function POST(event) {
	const { user, error } = requireToken(event);
	if (error) return error;
	const body = await event.request.json().catch(() => ({}));
	const wantsUrl = body.url !== undefined || body.kind === 'url';
	const wantsTelegram = body.link !== undefined || body.kind === 'telegram';

	if (wantsUrl) {
		let parsedUrl;
		try {
			parsedUrl = parseRemoteUrl(body.url);
		} catch (err) {
			return json({ error: err.message }, 400);
		}
		record({
			userId: user.id,
			action: 'import.request',
			detail: parsedUrl.href.slice(0, 300),
			ip: event.getClientAddress?.() ?? null
		});
		const job = createImportJob({
			userId: user.id,
			kind: 'url',
			source: parsedUrl.href,
			parentId: body.parentId || null,
			name: body.name || null
		});
		scheduleImportJob(job.id);
		return json({ job, statusUrl: `/api/v1/imports/${job.id}` }, 202);
	}

	if (!wantsTelegram) return json({ error: 'Send a Telegram post link or a URL.' }, 400);

	const parsed = parseTelegramLink(body.link);
	if (!parsed) return json({ error: 'That is not a valid Telegram link.' }, 400);
	if (!parsed.messageId) {
		return json({ error: 'That link points at a chat, not a post. Copy the link of a specific message.' }, 400);
	}
	const destination = body.chatId || STORAGE_CHAT_ID || user.tgId;
	if (!destination) return json({ error: 'Choose a destination chat first.' }, 400);
	if (!telegramEnabled) {
		return json({ error: 'Importing from Telegram needs TELEGRAM_BOT_TOKEN set on the server.' }, 503);
	}
	record({
		userId: user.id,
		action: 'import.request',
		detail: String(body.link).slice(0, 300),
		ip: event.getClientAddress?.() ?? null
	});
	const job = createImportJob({
		userId: user.id,
		kind: 'telegram',
		source: String(body.link),
		chatId: destination
	});
	scheduleImportJob(job.id);
	return json({ job, statusUrl: `/api/v1/imports/${job.id}` }, 202);
}
