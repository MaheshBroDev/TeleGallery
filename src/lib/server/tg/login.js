import { mtprotoConfig } from '../storage.js';
import { TgError, humanAuthError } from './errors.js';
import { libs } from './client.js';

const pending = new Map();

/**
 * A login keeps its client open: Telegram binds phone_code_hash to the auth key that
 * requested it, so signing in on a fresh connection is rejected. Holds one socket per
 * half-finished login, dropped after ten minutes. In-memory, so one replica only.
 */
function hold(client, details) {
	const key = `si_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
	pending.set(key, { ...details, client, at: Date.now() });
	const abandon = setTimeout(() => {
		const entry = pending.get(key);
		if (!entry) return;
		pending.delete(key);
		entry.client.disconnect().catch(() => {});
	}, 10 * 60 * 1000);
	abandon.unref?.();
	return key;
}

async function connect(sessionString = '') {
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

/** Telegram's own word for a refusal, carried to the API as a machine-facing code. */
function telegramCode(error) {
	const raw = String(error?.errorMessage || '');
	return /^[A-Z_]+$/.test(raw) ? raw : null;
}

function profileOf(user) {
	const name = [user?.firstName, user?.lastName].filter(Boolean).join(' ') || user?.username || 'Telegram user';
	return {
		tgUserId: user?.id ? String(user.id) : null,
		username: user?.username ?? null,
		displayName: name
	};
}

export async function startLogin({ phone }) {
	const digits = String(phone || '').replace(/[\s()-]/g, '');
	if (!/^\+\d{8,15}$/.test(digits)) {
		throw new TgError('Enter your number with the country code, like +14155550123.');
	}
	const { apiId, apiHash } = mtprotoConfig();
	const client = await connect();
	try {
		const sent = await client.sendCode({ apiId, apiHash }, digits);
		const state = {
			phone: digits,
			phoneCodeHash: sent.phoneCodeHash,
			isCodeViaApp: Boolean(sent.isCodeViaApp)
		};
		return { step: 'code', state: { ...state, loginKey: hold(client, { apiId, apiHash, state }) } };
	} catch (error) {
		await client.disconnect().catch(() => {});
		throw new TgError(humanAuthError(error), { status: 400, code: telegramCode(error) });
	}
}

export async function submitCode({ state, code }) {
	const key = state?.loginKey;
	const entry = key ? pending.get(key) : null;
	if (!entry || Date.now() - entry.at > 10 * 60 * 1000) {
		if (entry) {
			pending.delete(key);
			entry.client.disconnect().catch(() => {});
		}
		throw new TgError('That sign-in expired. Ask Telegram for a new code.', { status: 410 });
	}
	const { client } = entry;
	try {
		const { Api } = await libs();
		const auth = await client.invoke(
			new Api.auth.SignIn({
				phoneNumber: entry.state.phone,
				phoneCodeHash: entry.state.phoneCodeHash,
				phoneCode: String(code || '').trim()
			})
		);
		const user = auth?.user;
		const session = client.session.save();
		pending.delete(key);
		await client.disconnect().catch(() => {});
		return { step: 'ready', state: {}, session, profile: profileOf(user) };
	} catch (error) {
		const raw = String(error?.errorMessage || error?.message || '');
		if (/SESSION_PASSWORD_NEEDED/i.test(raw)) {
			pending.delete(key);
			return { step: 'password', state: { ...entry.state, passwordKey: hold(client, entry) } };
		}
		pending.delete(key);
		await client.disconnect().catch(() => {});
		console.error('[tg] sign-in failed:', raw || error);
		throw new TgError(humanAuthError(error), { status: 400, code: telegramCode(error) });
	}
}

export async function submitPassword({ state, password }) {
	const entry = pending.get(state?.passwordKey);
	if (!entry || Date.now() - entry.at > 10 * 60 * 1000) {
		throw new TgError('That sign-in expired. Ask Telegram for a new code.', { status: 410 });
	}
	pending.delete(state.passwordKey);
	try {
		const user = await entry.client.signInWithPassword(
			{ apiId: entry.apiId, apiHash: entry.apiHash },
			{
				password: async () => String(password || ''),
				onError: async (err) => {
					throw err;
				}
			}
		);
		const session = entry.client.session.save();
		return { step: 'ready', state: {}, session, profile: profileOf(user) };
	} catch (error) {
		throw new TgError(humanAuthError(error), { status: 400, code: telegramCode(error) });
	} finally {
		await entry.client.disconnect().catch(() => {});
	}
}
