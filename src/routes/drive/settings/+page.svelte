<script>
	import Topbar from '#lib/components/Topbar.svelte';
	import { formatBytes } from '#lib/format.js';
	import { toasts } from '#lib/toast.svelte.js';
	import { LogOut, Monitor, Smartphone, Trash2 } from 'lucide-svelte';
import { invalidateAll } from '$app/navigation';

	let { data } = $props();
    async function switchAccount(userId) {
        try {
            const res = await fetch('/api/accounts', { method:'POST', headers: {'content-type':'application/json'}, body:JSON.stringify({userId}) });
            if (!res.ok) throw new Error('Account no longer available');
            location.href = '/drive';
        } catch (err) { toasts.error(err.message); }
    }

	let sessions = $state([]);
	let busySession = $state('');

	$effect(() => {
		sessions = data.sessions || [];
	});

	const user = $derived(data.user);
	const usage = $derived(data.usage);
	const s = $derived(data.settings);

	const kindRows = $derived([
		{ label: 'Images', key: 'image' },
		{ label: 'Video', key: 'video' },
		{ label: 'Audio', key: 'audio' },
		{ label: 'Documents', key: 'document' },
		{ label: 'Other', key: 'other' }
	]);
	const maxKind = $derived(Math.max(1, ...kindRows.map((r) => usage.marked?.[r.key] || 0)));
	const name = $derived(
		[user.firstName, user.lastName].filter(Boolean).join(' ') || user.username || 'Telegram user'
	);

	async function revoke(id) {
		busySession = id;
		try {
			await fetch('/api/sessions', {
				method: 'DELETE',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ id })
			});
			sessions = sessions.filter((s) => s.id !== id);
			toasts.success('Signed that device out');
		} catch {
			toasts.error('Could not sign that device out');
		} finally {
			busySession = '';
		}
	}

	async function revokeAll() {
		busySession = 'all';
		try {
			await fetch('/api/sessions', {
				method: 'DELETE',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ all: true })
			});
			sessions = sessions.filter((s) => s.current);
			toasts.success('Other devices signed out');
			await invalidateAll();
		} catch {
			toasts.error('Could not sign other devices out');
		} finally {
			busySession = '';
		}
	}

	async function logout() {
		await fetch('/api/auth/logout', { method: 'POST' });
		location.href = '/';
	}
</script>

<Topbar {data} title="Settings" subtitle="Account, storage, connection" showUpload={false} />

<div class="flex-1 overflow-y-auto">
	<div class="mx-auto max-w-3xl px-4 py-6 sm:px-6">
		<!-- account -->
		<section class="border-t border-rule pt-4">
			<div class="flex items-center justify-between">
				<span class="text-[11.5px] font-medium text-ink-3">01 — Account</span>
				<button class="btn btn-quiet text-[11px]" onclick={logout}><LogOut size={12} /> Log out</button>
			</div>
			<div class="mt-4 flex items-center gap-4">
				{#if user.photoUrl}
					<img src={user.photoUrl} alt="" class="h-12 w-12 border border-rule object-cover grayscale" />
				{:else}
					<span class="grid h-12 w-12 place-items-center border border-rule-strong bg-paper-2 text-sm text-ink-2">
						{(user.firstName?.[0] || 'T').toUpperCase()}
					</span>
				{/if}
				<div class="min-w-0">
					<p class="truncate font-display text-2xl leading-tight text-ink">{name}</p>
					<p class="text-[11.5px] text-ink-3 mt-1">
						{user.username ? '@' + user.username : user.isDemo ? 'demo account' : 'telegram account'}
					</p>
				</div>
			</div>
		</section>

        <section class="mt-8 border-t border-rule pt-4">
            <h2 class="font-display text-lg">Accounts on this browser</h2>
            <p class="text-xs text-ink-3 mt-1">Each account has its own separate drive. Sessions can expire or be revoked.</p>
            {#each data.accounts as account (account.user.id)}
                <div class="flex items-center gap-3 border-b border-rule py-3 text-sm">
                    <span class="flex-1">{account.user.firstName || account.user.username || 'Account'} {account.user.username ? `(@${account.user.username})` : ''}</span>
                    {#if account.current}<span class="text-ink-3">Current</span>{:else}<button class="btn btn-ghost" onclick={() => switchAccount(account.user.id)}>Switch</button>{/if}
                </div>
            {/each}
            <a class="btn btn-ghost mt-3" href="/login?add=1">Add another account</a>
        </section>

		<!-- sessions -->
		<section class="mt-10 border-t border-rule pt-4">
			<div class="flex items-center justify-between">
				<span class="text-[11.5px] font-medium text-ink-3">02 — Active sessions</span>
				{#if sessions.filter((s) => !s.current).length}
					<button class="btn btn-quiet text-[11px]" onclick={revokeAll} disabled={busySession === 'all'}>
						Sign out other devices
					</button>
				{/if}
			</div>

			<div class="mt-3 border-t border-rule">
				{#each sessions as session (session.id)}
					<div class="flex items-center gap-3 border-b border-rule py-2.5">
						<span class="text-ink-3">
							{#if /iPhone|iPad|Android/.test(session.device)}
								<Smartphone size={14} strokeWidth={1.6} />
							{:else}
								<Monitor size={14} strokeWidth={1.6} />
							{/if}
						</span>
						<div class="min-w-0 flex-1">
							<p class="truncate text-[12.5px] text-ink">
								{session.device}
								{#if session.current}
									<span class="ml-1.5 border border-accent/40 px-1 py-px text-[10.5px] text-accent">
										this device
									</span>
								{/if}
							</p>
							<p class="mt-0.5 text-[11.5px] text-ink-3">
								{session.ip || 'unknown ip'} · active {new Date(session.lastSeenAt).toLocaleDateString()}
							</p>
						</div>
						{#if !session.current}
							<button
								class="btn btn-quiet text-[11px] text-danger"
								onclick={() => revoke(session.id)}
								disabled={busySession === session.id}
								title="Sign out this device"
							>
								<Trash2 size={11} /> Sign out
							</button>
						{/if}
					</div>
				{/each}
			</div>
			<p class="mt-2 text-[11px] leading-5 text-ink-3">
				Every browser that signs in with your Telegram account gets its own session. Revoking one does not
				affect the others.
			</p>
		</section>

		<!-- storage -->
		<section class="mt-10 border-t border-rule pt-4">
			<div class="flex items-center justify-between">
				<span class="text-[11.5px] font-medium text-ink-3">03 — Storage</span>
			</div>

			<dl class="mt-4 grid gap-px border border-rule bg-rule sm:grid-cols-3">
				{#each [{ k: 'Used', v: formatBytes(usage.bytes) }, { k: 'Files', v: usage.files }, { k: 'In trash', v: formatBytes(usage.trashBytes) }] as tile}
					<div class="bg-paper-2 px-4 py-3.5">
						<dt class="text-[11.5px] font-medium text-ink-3">{tile.k}</dt>
						<dd class="mt-1 font-display text-2xl leading-none text-ink">{tile.v}</dd>
					</div>
				{/each}
			</dl>

			<div class="mt-5">
				<span class="text-[11.5px] font-medium text-ink-3">By type</span>
				<div class="mt-2 border-t border-rule">
					{#each kindRows as row (row.key)}
						<div class="flex items-center gap-3 border-b border-rule py-2">
							<span class="w-20 text-[11px] text-ink-3">{row.label}</span>
							<div class="h-1.5 flex-1 bg-paper-3">
								<div
									class="h-full bg-ink-2"
									style="width:{Math.round(((usage.marked?.[row.key] || 0) / maxKind) * 100)}%"
								></div>
							</div>
							<span class="w-16 text-right text-[11px] text-ink-3">
								{formatBytes(usage.marked?.[row.key] || 0)}
							</span>
						</div>
					{/each}
				</div>
			</div>
		</section>

		<!-- telegram -->
		<section class="mt-10 border-t border-rule pt-4">
			<span class="text-[11.5px] font-medium text-ink-3">04 — Telegram</span>
			<div class="mt-3 flex items-center justify-between gap-4 border-t border-rule py-3">
				<span class="text-[12.5px] text-ink-2">Files are kept</span>
				<span class="flex items-center gap-2 text-[12.5px] text-ink">
					<span
						class="h-1.5 w-1.5 rounded-full {s.telegramEnabled ? 'bg-success' : 'bg-warn'}"
					></span>
					{s.telegramEnabled ? 'in your Telegram chat' : 'on this server'}
				</span>
			</div>
			<p class="mt-3 text-[12px] leading-6 text-ink-2">
				{s.telegramEnabled
					? 'Only you can open them. Nothing is shared unless you create a link.'
					: 'Connect Telegram to keep your files in your own chat instead.'}
			</p>
		</section>

		<!-- about -->
		<section class="mt-10 border-t border-rule pt-4">
			<span class="text-[11.5px] font-medium text-ink-3">05 — About</span>
			<p class="mt-3 max-w-[38rem] text-[12.5px] leading-6 text-ink-2">
				{s.siteName} keeps your files in your own Telegram chat and remembers where each one lives.
				Nothing is shared unless you create a link.
			</p>
			<p class="mt-3 text-[11.5px] text-ink-2">
				Private by default · sessions end after 30 days
			</p>
		</section>
	</div>
</div>
