<script>
	import { onMount } from 'svelte';
	import { Copy, Check, KeyRound, Terminal, Cloud, Trash2, LoaderCircle } from 'lucide-svelte';

	let { data } = $props();
	const origin = $derived(data.origin || (typeof location !== 'undefined' ? location.origin : ''));
	let tokens = $state([]);
	let fresh = $state(null);
	let busy = $state(false);
	let error = $state(null);
	let copied = $state(null);

	async function refresh() {
		const res = await fetch('/api/tokens');
		const body = await res.json().catch(() => ({}));
		if (res.ok) tokens = body.tokens || [];
	}

	onMount(refresh);

	async function create() {
		busy = true;
		error = null;
		try {
			const res = await fetch('/api/tokens', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ name: `${navigator.platform || 'device'} · ${new Date().toISOString().slice(0, 10)}` })
			});
			const body = await res.json().catch(() => ({}));
			if (!res.ok) throw new Error(body.error || 'That token could not be created.');
			fresh = body.token;
			await refresh();
		} catch (err) {
			error = err.message;
		} finally {
			busy = false;
		}
	}

	async function revoke(id) {
		const res = await fetch(`/api/tokens/${id}`, { method: 'DELETE' });
		if (res.ok) await refresh();
	}

	async function copy(text, key) {
		try {
			await navigator.clipboard.writeText(text);
			copied = key;
			setTimeout(() => (copied = null), 1600);
		} catch {
			error = 'Your browser blocked the clipboard. Select the text and copy it manually.';
		}
	}

	const install = $derived(`curl -fsSL ${origin}/install.sh | bash -s -- --token ${fresh || 'tgd_YOUR_TOKEN'}`);
	const rclone = $derived(`[teledrive]
type = webdav
url = ${origin}/dav
vendor = other
user = ${data.user.username || 'you'}
pass = ${fresh || 'tgd_YOUR_TOKEN'}`);
</script>

<svelte:head><title>Helper · TeleDrive</title></svelte:head>

<div class="mx-auto max-w-3xl">
	<h1 class="display text-[clamp(1.7rem,3vw,2.2rem)] leading-none">The command line</h1>
	<p class="mt-2 text-[13px] leading-relaxed text-ink-2">
		One script installs the uploader, writes your API key to a file only you can read, and checks it. Copy it from here.
	</p>
	<p class="mt-3 text-[12.5px] text-ink-2">
		<a href="/api-doc" class="font-medium text-ink underline underline-offset-4 hover:text-accent">Read the full API reference →</a>
	</p>

	{#if error}
		<p role="alert" class="mt-4 text-[12px] text-danger">{error}</p>
	{/if}

	<section class="mt-6 border border-rule bg-[var(--shell)]">
		<div class="flex flex-wrap items-center justify-between gap-3 border-b border-rule px-4 py-3">
			<div class="flex items-center gap-2">
				<KeyRound size={14} class="text-ink-2" />
				<h2 class="text-[13px] font-semibold text-ink">API key</h2>
			</div>
			<button class="btn btn-ghost px-3 py-1.5 text-[12px]" onclick={create} disabled={busy}>
				{#if busy}<LoaderCircle size={13} class="animate-spin" />{/if}
				{fresh ? 'Create another' : 'Create a key'}
			</button>
		</div>

		{#if fresh}
			<div class="border-b border-rule bg-paper-2 px-4 py-3">
				<p class="text-[11.5px] text-ink-2">This is the only time it is shown. It is stored hashed.</p>
				<div class="mt-2 flex items-center gap-2">
					<code class="min-w-0 flex-1 truncate rounded-[6px] border border-rule bg-[var(--mist)] px-2.5 py-1.5 text-[12px]">{fresh}</code>
					<button class="btn btn-ghost px-2.5 py-1.5" onclick={() => copy(fresh, 'token')} aria-label="Copy key">
						{#if copied === 'token'}<Check size={13} />{:else}<Copy size={13} />{/if}
					</button>
				</div>
			</div>
		{/if}

		<ul class="divide-y divide-rule">
			{#each tokens as token}
				<li class="flex items-center gap-3 px-4 py-2.5 text-[12px]">
					<span class="min-w-0 flex-1 truncate text-ink">{token.name}</span>
					<span class="num text-ink-2">{token.prefix}…</span>
					<span class="num text-ink-2">{token.lastUsedAt ? 'used ' + token.lastUsedAt.slice(0, 10) : 'never used'}</span>
					{#if token.revokedAt}
						<span class="text-ink-2">revoked</span>
					{:else}
						<button
							class="inline-flex items-center gap-1 text-ink-2 hover:text-danger"
							onclick={() => revoke(token.id)}
							aria-label="Revoke {token.name}"
						>
							<Trash2 size={13} />
						</button>
					{/if}
				</li>
			{:else}
				<li class="px-4 py-3 text-[12px] text-ink-2">No keys yet. Create one to install the uploader.</li>
			{/each}
		</ul>
	</section>

	<section class="mt-5">
		<h2 class="flex items-center gap-2 text-[13px] font-semibold text-ink"><Terminal size={14} class="text-ink-2" /> Install</h2>
		<p class="mt-1 text-[12px] text-ink-2">Paste this in a terminal. It needs curl and node 18 or newer.</p>
		<div class="mt-2 flex items-start gap-2">
			<pre class="min-w-0 flex-1 overflow-x-auto rounded-[8px] border border-rule bg-[var(--shell)] px-3 py-2.5 text-[11.5px] leading-relaxed"><code>{install}</code></pre>
			<button class="btn btn-ghost px-2.5 py-2" onclick={() => copy(install, 'install')} aria-label="Copy install command">
				{#if copied === 'install'}<Check size={13} />{:else}<Copy size={13} />{/if}
			</button>
		</div>
		<p class="mt-2 text-[11.5px] text-ink-2">
			Then: <code class="text-ink">teledrive put ./file.zip</code> · <code class="text-ink">teledrive ls</code> ·
			<code class="text-ink">teledrive sync ./photos</code>
		</p>
	</section>

	<section class="mt-6">
		<h2 class="flex items-center gap-2 text-[13px] font-semibold text-ink"><Cloud size={14} class="text-ink-2" /> Mount it with rclone</h2>
		<p class="mt-1 text-[12px] leading-relaxed text-ink-2">
			The drive speaks WebDAV at <code class="text-ink">/dav</code>, so any client that understands WebDAV works:
			rclone, Cyberduck, Finder, Windows Explorer. Use your username and an API key as the password.
		</p>
		<div class="mt-2 flex items-start gap-2">
			<pre class="min-w-0 flex-1 overflow-x-auto rounded-[8px] border border-rule bg-[var(--shell)] px-3 py-2.5 text-[11.5px] leading-relaxed"><code>{rclone}</code></pre>
			<button class="btn btn-ghost px-2.5 py-2" onclick={() => copy(rclone, 'rclone')} aria-label="Copy rclone config">
				{#if copied === 'rclone'}<Check size={13} />{:else}<Copy size={13} />{/if}
			</button>
		</div>
		<p class="mt-2 text-[11.5px] text-ink-2">
			Then <code class="text-ink">rclone sync ./photos teledrive:photos</code> — it mirrors like rsync, only changed files move.
		</p>
	</section>

	<section class="mt-6 border-t border-rule pt-4">
		<h2 class="text-[13px] font-semibold text-ink">The API, if you would rather call it yourself</h2>
		<pre class="mt-2 overflow-x-auto rounded-[8px] border border-rule bg-[var(--shell)] px-3 py-2.5 text-[11.5px] leading-relaxed"><code>{`curl -H "Authorization: Bearer ${fresh || 'tgd_YOUR_TOKEN'}" ${origin}/api/v1/files
curl -H "Authorization: Bearer ${fresh || 'tgd_YOUR_TOKEN'}" -F file=@photo.jpg ${origin}/api/v1/files
curl -H "Authorization: Bearer ${fresh || 'tgd_YOUR_TOKEN'}" -o photo.jpg ${origin}/api/v1/files/<id>/content`}</code></pre>
		<p class="mt-2 text-[11.5px] text-ink-2">
			Range requests work on downloads, so video and audio seek. <code class="text-ink">POST /api/v1/uploads</code>
			then <code class="text-ink">PUT …/parts/&lt;n&gt;</code> and <code class="text-ink">POST …/complete</code> handles files
			too large for one request; <code class="text-ink">GET /api/v1/uploads/:id</code> resumes from the parts already received.
			The CLI resumes interrupted uploads automatically, and <code class="text-ink">POST /api/v1/imports</code> queues Telegram links
			or public URLs as background jobs.
		</p>
	</section>
</div>
