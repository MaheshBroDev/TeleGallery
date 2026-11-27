export class TgError extends Error {
	constructor(message, { status = 400, code = null } = {}) {
		super(message);
		this.name = 'TgError';
		this.status = status;
		this.code = code;
	}
}

export function describeError(error) {
	if (error instanceof TgError) return { message: error.message, status: error.status, code: error.code };
	return { message: 'Something went wrong just now. Try again.', status: 500, code: 'error' };
}

export function humanAuthError(error) {
	const raw = String(error?.errorMessage || error?.message || error || '');
	if (/PHONE_CODE_INVALID|PHONE_CODE_EXPIRED/i.test(raw)) return 'That code did not match. Check the code Telegram sent you.';
	if (/PHONE_NUMBER_INVALID/i.test(raw)) return 'That phone number does not look right. Include the country code.';
	if (/PASSWORD_HASH_INVALID/i.test(raw)) return 'That password did not match. Try again.';
	if (/PHONE_NUMBER_BANNED|USER_DEACTIVATED/i.test(raw)) return 'Telegram will not sign this number in right now.';
	if (/FLOOD/i.test(raw)) return 'Too many attempts. Wait a minute, then try again.';
	if (/API_ID|API_HASH|CONFIG/i.test(raw)) return 'Telegram sign-in is not set up on this server yet.';
	return 'Telegram could not sign you in just now. Try again.';
}
