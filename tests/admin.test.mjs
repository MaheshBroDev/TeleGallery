import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'admin-'));
process.env.TG_PROVIDER = 'simulated';
process.env.ADMIN_TG_IDS = 'tg:simulated:admin-1';

const { db } = await import('../src/lib/server/db.js');
const auth = await import('../src/lib/server/auth.js');
const admin = await import('../src/lib/server/admin.js');
const store = await import('../src/lib/server/tg/store.js');
const { seal } = await import('../src/lib/server/tg/crypto.js');
const overviewRoute = await import('../src/routes/api/admin/overview/+server.js');
const usersRoute = await import('../src/routes/api/admin/users/+server.js');
const banRoute = await import('../src/routes/api/admin/users/[id]/+server.js');
const reviewRoute = await import('../src/routes/api/admin/review/+server.js');

const adminId = auth.upsertUser({ tgId: 'tg:simulated:admin-1', username: 'boss', firstName: 'Boss' });
const personId = auth.upsertUser({ tgId: 'tg:simulated:person-1', username: 'person', firstName: 'Person' });

store.saveAccount(personId, {
	provider: 'simulated',
	sessionSealed: seal('sim:test'),
	phone: '+94710513879',
	profile: { tgUserId: 'sim-9', username: 'person', displayName: 'Person One' }
});

function eventFor(userId, { body = null, params = {}, search = '' } = {}) {
	const { id } = auth.createSession(userId, {});
	return {
		cookies: {
			get: (name) => (name === auth.SESSION_COOKIE ? id : undefined),
			set() {},
			delete() {}
		},
		getClientAddress: () => '203.0.113.9',
		request: new Request('https://drive.test/api/admin', {
			method: body ? 'PATCH' : 'GET',
			headers: { 'content-type': 'application/json' },
			body: body ? JSON.stringify(body) : undefined
		}),
		url: new URL(`https://drive.test/api/admin${search}`),
		params
	};
}

test('a signed-in person who is not an admin cannot read the dashboard', async () => {
	const res = await overviewRoute.GET(eventFor(personId));
	assert.equal(res.status, 404);
	const res2 = await usersRoute.GET(eventFor(personId));
	assert.equal(res2.status, 404);
});

test('an anonymous request gets nothing either', async () => {
	const event = {
		cookies: { get: () => undefined, set() {}, delete() {} },
		getClientAddress: () => null,
		request: new Request('https://drive.test/api/admin'),
		url: new URL('https://drive.test/api/admin'),
		params: {}
	};
	const res = await overviewRoute.GET(event);
	assert.equal(res.status, 401);
});

test('an admin sees real counts', async () => {
	const res = await overviewRoute.GET(eventFor(adminId));
	assert.equal(res.status, 200);
	const body = await res.json();
	assert.ok(body.stats.users >= 2, 'both accounts counted');
	assert.equal(body.stats.accounts, 1);
	assert.ok(Array.isArray(body.people));
	assert.equal(body.people[0].phone, '+94710513879');
});

test('suspending needs a written reason', async () => {
	const res = await banRoute.PATCH(eventFor(adminId, { body: { banned: true, reason: 'no' }, params: { id: String(personId) } }));
	assert.equal(res.status, 400);
});

test('suspending revokes sessions, blocks the person, and is logged with the reason', async () => {
	const before = auth.createSession(personId, {});
	assert.ok(auth.getSessionUser(before.id), 'session exists before the ban');

	const res = await banRoute.PATCH(
		eventFor(adminId, { body: { banned: true, reason: 'uploaded a private photo of someone else' }, params: { id: String(personId) } })
	);
	assert.equal(res.status, 200);
	assert.equal(auth.getSessionUser(before.id), null, 'their sessions are gone');

	const entry = db
		.prepare("SELECT * FROM audit_log WHERE action = 'admin.ban' ORDER BY id DESC LIMIT 1")
		.get();
	assert.equal(entry.subject_user_id, personId);
	assert.equal(entry.user_id, adminId);
	assert.match(entry.detail, /private photo/);

	const blocked = await overviewRoute.GET(eventFor(personId));
	assert.equal(blocked.status, 403, 'a suspended person is refused before any admin check');

	const restore = await banRoute.PATCH(eventFor(adminId, { body: { banned: false }, params: { id: String(personId) } }));
	assert.equal(restore.status, 200);
});

test('a suspended account cannot sign in again', async () => {
	await banRoute.PATCH(eventFor(adminId, { body: { banned: true, reason: 'testing the sign-in gate' }, params: { id: String(personId) } }));
	const { finishSignIn } = await import('../src/lib/server/tg/finish.js');
	const event = eventFor(adminId);
	assert.throws(
		() =>
			finishSignIn(event, {
				provider: 'simulated',
				phone: '+94710513879',
				session: 'sim:again',
				profile: { tgUserId: 'person-1', displayName: 'Person One' }
			}),
		(err) => err.status === 403 && /suspended/i.test(err.message)
	);
	await banRoute.PATCH(eventFor(adminId, { body: { banned: false }, params: { id: String(personId) } }));
});

test('reviewing content without a reason is refused before anything is read', async () => {
	const res = await reviewRoute.POST(
		{
			...eventFor(adminId),
			request: new Request('https://drive.test/api/admin/review', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ userId: personId, chatId: 'sim-chat-1', reason: '' })
			})
		}
	);
	assert.equal(res.status, 400);
	const body = await res.json();
	assert.match(body.error, /reason/i);
});

test('an audited review records who looked, at whom, and why', async () => {
	const provider = await import('../src/lib/server/tg/provider.js').then((m) => m.getProvider());
	const chats = await provider.listChats({});
	store.replaceChats(personId, chats);
	const chatId = chats[0].chatId;

	const res = await reviewRoute.POST({
		...eventFor(adminId),
		request: new Request('https://drive.test/api/admin/review', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ userId: personId, chatId, reason: 'abuse report from a shared link' })
		})
	});
	assert.equal(res.status, 200);

	const entry = db
		.prepare("SELECT * FROM audit_log WHERE action = 'admin.content.view' ORDER BY id DESC LIMIT 1")
		.get();
	assert.ok(entry, 'the view is in the log');
	assert.equal(entry.user_id, adminId);
	assert.equal(entry.subject_user_id, personId);
	assert.equal(entry.ip, '203.0.113.9');
	assert.match(entry.detail, /abuse report/);
});

test('a suspended person is refused by the ordinary request gate too', async () => {
	const { requireUser } = await import('../src/lib/server/http.js');
	const { id } = auth.createSession(personId, {});
	await banRoute.PATCH(eventFor(adminId, { body: { banned: true, reason: 'gate check' }, params: { id: String(personId) } }));
	const previous = auth.createSession(personId, {});
	const gate = requireUser({
		cookies: { get: () => previous.id },
		getClientAddress: () => null,
		request: new Request('https://drive.test/api/files'),
		url: new URL('https://drive.test/api/files')
	});
	assert.equal(gate.user, null);
	assert.equal(gate.error.status, 403);
	await banRoute.PATCH(eventFor(adminId, { body: { banned: false }, params: { id: String(personId) } }));
	assert.ok(id);
});
