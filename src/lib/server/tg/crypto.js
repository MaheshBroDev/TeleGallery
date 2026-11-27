import crypto from 'node:crypto';
import { SESSION_SECRET } from '../config.js';

/**
 * A Telegram session string is a login credential: whoever holds it can act as the
 * person. It is stored sealed with the app secret and only opened for a request that
 * already proved it owns the account.
 */
const key = crypto.createHash('sha256').update(`tg-session:${SESSION_SECRET}`).digest();

export function seal(value) {
	if (!value) return null;
	const iv = crypto.randomBytes(12);
	const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
	const body = Buffer.concat([cipher.update(String(value), 'utf8'), cipher.final()]);
	return ['v1', iv.toString('base64url'), cipher.getAuthTag().toString('base64url'), body.toString('base64url')].join('.');
}

export function open(sealed) {
	if (!sealed) return null;
	const [version, iv, tag, body] = String(sealed).split('.');
	if (version !== 'v1' || !iv || !tag || !body) return null;
	try {
		const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64url'));
		decipher.setAuthTag(Buffer.from(tag, 'base64url'));
		return Buffer.concat([decipher.update(Buffer.from(body, 'base64url')), decipher.final()]).toString('utf8');
	} catch {
		return null;
	}
}
