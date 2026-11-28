<script>
	import { onMount } from 'svelte';
	import { formatBytes } from '#lib/format.js';
	import { Search, ShieldOff, ShieldCheck, X } from 'lucide-svelte';

	let users = $state([]);
	let q = $state('');
	let filter = $state('all');
	let loading = $state(true);
	let error = $state(null);
	let target = $state(null);
	let reason = $state('');
	let busy = $state(false);

	const filters = [
		{ id: 'all', label: 'Everyone' },
		{ id: 'connected', label: 'Connected' },
		{ id: 'admins', label: 'Admins' },
		{ id: 'banned', label: 'Suspended' }
	];

	async function load() {
		loading = true;
		error = null;
		try {
			const res = await fetch(`/api/admin/users?q=${encodeURIComponent(q)}&filter=${filter}`);
			const body = await res.json();
			if (!res.ok) throw new Error(body.error || 'Could not load people.');
			users = body.users;
		} catch (err) {
			error = err.message;
		} finally {
			loading = false;
		}
	}

	onMount(load);

	let timer;
	function onSearch(event) {
		q = event.target.value;
		clearTimeout(timer);
		timer = setTimeout(load, 220);
	}

	function setFilter(id) {
		filter = id;
		load();
	}

	function openBan(user) {
		target = user;
		reason = '';
	}

	async function confirmBan() {
		if (!target || reason.trim().length < 4) return;
		busy = true;
		try {
			const res = await fetch(`/api/admin/users/${target.id}`, {
				method: 'PATCH',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ banned: true, reason: reason.trim() })
			});
			const body = await res.json();
			if (!res.ok) throw new Error(body.error || 'That did not work.');
			target = null;
			await load();
		} catch (err) {
			error = err.message;
		} finally {
			busy = false;
		}
	}

	async function restore(user) {
		busy = true;
		try {
			const res = await fetch(`/api/admin/users/${user.id}`, {
				method: 'PATCH',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ banned: false })
			});
			const body = await res.json();
			if (!res.ok) throw new Error(body.error || 'That did not work.');
			await load();
		} catch (err) {
			error = err.message;
		} finally {
			busy = false;
		}
	}
</script>

<svelte:head>
	<title>People · Administration</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<div class="flex flex-wrap items-center gap-3">
	<label class="relative flex-1 min-w-[14rem]">
		<Search size={14} class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-2" />
		<input class="input pl-8" placeholder="Search name, username or Telegram id" value={q} oninput={onSearch} />
	</label>
	<div class="flex flex-wrap gap-1">
		{#each filters as item}
			<button
				class="rounded-full border px-3 py-1.5 text-[12px] font-medium transition-colors {filter === item.id
					? 'border-accent bg-accent text-[var(--on-thread)]'
					: 'border-rule-strong text-ink-2 hover:text-ink'}"
				onclick={() => setFilter(item.id)}
			>
				{item.label}
			</button>
		{/each}
	</div>
</div>

{#if error}
	<p class="mt-3 rounded-lg border border-danger/40 bg-danger/6 px-3 py-2 text-[12.5px] text-danger">{error}</p>
{/if}

<section class="card mt-4 overflow-hidden">
	<div class="overflow-x-auto">
		<table class="w-full min-w-[52rem] border-collapse text-left">
			<thead>
				<tr class="border-b border-rule text-[11px] uppercase tracking-[0.12em] text-ink-2">
					<th class="px-4 py-3 font-semibold">Person</th>
					<th class="px-3 py-3 font-semibold">Chats</th>
					<th class="px-3 py-3 font-semibold">Files</th>
					<th class="px-3 py-3 font-semibold">Size</th>
					<th class="px-3 py-3 font-semibold">Last seen</th>
					<th class="px-4 py-3 text-right font-semibold">Action</th>
				</tr>
			</thead>
			<tbody>
				{#each users as user (user.id)}
					<tr class="border-b border-rule/70 text-[13px] {user.bannedAt ? 'opacity-60' : ''}">
						<td class="px-4 py-3">
							<p class="flex items-center gap-1.5 font-medium text-ink">
								{user.name}
								{#if user.role === 'admin'}
									<span class="rounded bg-accent/12 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-accent-ink">admin</span>
								{/if}
								{#if user.bannedAt}
									<span class="rounded bg-danger/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-danger">suspended</span>
								{/if}
							</p>
							<p class="num mt-0.5 text-[11.5px] text-ink-2">
								{user.username ? '@' + user.username + ' · ' : ''}{user.tgId || 'no telegram id'}{user.account ? ' · connected' : ''}
							</p>
							{#if user.banReason}
								<p class="mt-1 text-[11.5px] text-danger">Reason: {user.banReason}</p>
							{/if}
						</td>
						<td class="num px-3 py-3 text-ink-2">{user.chats}</td>
						<td class="num px-3 py-3 text-ink-2">{user.files}</td>
						<td class="num px-3 py-3 text-ink-2">{formatBytes(user.bytes)}</td>
						<td class="num px-3 py-3 text-ink-2">{user.lastLoginAt ? user.lastLoginAt.slice(0, 10) : '—'}</td>
						<td class="px-4 py-3 text-right">
							{#if user.bannedAt}
								<button class="btn btn-ghost" disabled={busy} onclick={() => restore(user)}>
									<ShieldCheck size={13} /> Restore
								</button>
							{:else}
								<button class="btn btn-danger" onclick={() => openBan(user)}>
									<ShieldOff size={13} /> Suspend
								</button>
							{/if}
						</td>
					</tr>
				{:else}
					<tr>
						<td colspan="6" class="px-4 py-8 text-center text-[13px] text-ink-2">
							{loading ? 'Loading people…' : 'Nobody matches that.'}
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
</section>

<p class="mt-3 text-[12px] text-ink-2">
	Suspending someone signs them out everywhere and blocks new sign-ins until you restore them. It never deletes their files.
</p>

{#if target}
	<div class="fixed inset-0 z-50 grid place-items-center bg-ink/40 p-4" role="dialog" aria-modal="true" aria-labelledby="ban-title">
		<form class="card w-full max-w-[26rem] p-5" onsubmit={(event) => { event.preventDefault(); confirmBan(); }}>
			<div class="flex items-start justify-between">
				<div>
					<h2 id="ban-title" class="text-[15px] font-semibold text-ink">Suspend {target.name}?</h2>
					<p class="mt-1 text-[12.5px] text-ink-2">They are signed out immediately. Their files stay intact.</p>
				</div>
				<button type="button" class="icon-btn" onclick={() => (target = null)} aria-label="Cancel">
					<X size={15} />
				</button>
			</div>
			<label class="mt-4 block text-[12px] font-medium text-ink-2" for="ban-reason">Reason (kept in the audit log)</label>
			<textarea
				id="ban-reason"
				class="input mt-1.5 h-20 resize-none"
				bind:value={reason}
				placeholder="e.g. uploading someone else's private material"
			></textarea>
			<div class="mt-4 flex justify-end gap-2">
				<button type="button" class="btn btn-quiet" onclick={() => (target = null)}>Cancel</button>
				<button class="btn btn-primary" disabled={busy || reason.trim().length < 4}>Suspend account</button>
			</div>
		</form>
	</div>
{/if}
