import { mtprotoConfig } from '../storage.js';
import { TgError } from './errors.js';
import { createPool } from './pool.js';

export async function libs() {
	try {
		const [{ TelegramClient, Api }, { StringSession }] = await Promise.all([
			import('teleproto'),
			import('teleproto/sessions/index.js')
		]);
		return { TelegramClient, Api, StringSession };
	} catch {
		throw new TgError('Telegram sign-in is not available in this build.', { status: 501 });
	}
}

async function open(sessionString = '') {
	const { apiId, apiHash, missing } = mtprotoConfig();
	if (missing.length) {
		throw new TgError('Telegram sign-in needs the app credentials before it can start.', {
			status: 501,
			code: 'not_configured'
		});
	}
	const { TelegramClient, StringSession } = await libs();
	const client = new TelegramClient(new StringSession(sessionString), apiId, apiHash, {
		connectionRetries: 3,
		autoReconnect: false,
		requestRetries: 2,
		timeout: 20000
	});
	await client.connect();
	return client;
}

const pool = createPool({ open });

export const acquire = pool.acquire;
export const release = pool.release;
export const withClient = pool.withClient;
export const poolStats = pool.stats;
