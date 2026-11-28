<script>
	import { onMount } from 'svelte';
	import { formatBytes } from '#lib/format.js';
	import { Eye, FileText, Image, Music, Video, Archive, ShieldAlert } from 'lucide-svelte';

	let people = $state([]);
	let person = $state(null);
	let chats = $state([]);
	let chat = $state(null);
	let items = $state([]);
	let nextCursor = $state(null);
	let reason = $state('');
	let error = $state(null);
	let busy = $state(false);
	let opened = $state(false);

	const kinds = { image: Image, video: Video, audio: Music, document: FileText, archive: Archive };
	const readyt = $derived(Boolean(person && chat && reason.trim().length >= 4));

	async function loadPeople() {
		const res = await fetch('/api/admin/review');
		const body = await res.json();
		if (res.ok) people = body.people;
		else error = body.error;
	}
	onMount(loadPeople);

	async function pickPerson(p) {
		person = p;
		chat = null;
		items = [];
		opened = false;
		error = null;
		const res = await fetch(`/api/admin/review?userId=${p.id}`);
		const body = await res.json();
		if (res.ok) chats = body.chats;
		else error = body.error;
	}

	async function openGallery() {
		if (!readyt) return;
		busy = true;
		error = null;
		try {
			const res = await fetch('/api/admin/review', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ userId: person.id, chatId: chat.chatId, reason: reason.trim(), filter: 'all' })
			});
			const body = await res.json();
			if (!res.ok) throw new Error(body.error || 'That chat could not be read.');
			items = body.items;
			nextCursor = body.nextCursor;
			opened = true;
		} catch (err) {
			error = err.message;
		} finally {
			busy = false;
		}
	}

	const fileHref = (item) =>
		`/api/admin/review/file?userId=${person.id}&chatId=${encodeURIComponent(chat.chatId)}&messageId=${item.messageId}&reason=${encodeURIComponent(reason.trim())}`;
</script>

<svelte:head>
	<title>Review · Administration</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<div class="card flex items-start gap-3 border-warn/35 bg-warn/6 p-3.5">
	<ShieldAlert size={16} class="mt-0.5 shrink-0 text-warn" />
	<p class="text-[12.5px] leading-relaxed text-ink-2">
		<span class="font-medium text-ink">Review mode.</span> Opening someone else’s gallery is allowed for moderation only. A written
		reason is required, and every gallery you open and every file you open is recorded against your account with that reason.
	</p>
</div>

<div class="mt-4 grid gap-4 lg:grid-cols-[18rem_1fr]">
	<div class="card p-3">
		<p class="px-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-3">People with an account</p>
		<ul class="mt-2 max-h-[16rem] space-y-0.5 overflow-y-auto">
			{#each people as p (p.id)}
				<li>
					<button
						class="w-full rounded-[9px] px-2.5 py-2 text-left transition-colors {person?.id === p.id
							? 'bg-accent/12'
							: 'hover:bg-paper-3'}"
						onclick={() => pickPerson(p)}
					>
						<span class="flex items-center justify-between gap-2">
							<span class="truncate text-[12.5px] font-medium text-ink">{p.name}</span>
							<span class="num shrink-0 text-[11px] text-ink-3">{p.media}</span>
						</span>
						<span class="num mt-0.5 block truncate text-[11px] text-ink-3">{p.phone || p.tgId || '—'}</span>
					</button>
				</li>
			{:else}
				<li class="px-2 py-3 text-[12px] text-ink-2">Nobody has connected an account yet.</li>
			{/each}
		</ul>

		{#if person}
			<p class="mt-3 px-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-3">Their chats</p>
			<ul class="mt-1.5 max-h-[14rem] space-y-0.5 overflow-y-auto">
				{#each chats as c}
					<li>
						<button
							class="flex w-full items-center justify-between gap-2 rounded-[9px] px-2.5 py-1.5 text-left transition-colors {chat?.chatId === c.chatId
								? 'bg-accent/12'
								: 'hover:bg-paper-3'}"
							onclick={() => { chat = c; items = []; opened = false; }}
						>
							<span class="truncate text-[12px] text-ink">{c.title}</span>
							<span class="num shrink-0 text-[11px] text-ink-3">{c.media}</span>
						</button>
					</li>
				{:else}
					<li class="px-2 py-2 text-[12px] text-ink-2">No chats fetched for this person.</li>
				{/each}
			</ul>
		{/if}
	</div>

	<div class="card p-4">
		<div class="flex flex-wrap items-end gap-2">
			<label class="min-w-[14rem] flex-1">
				<span class="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-3">Reason for review</span>
				<input class="input mt-1" bind:value={reason} placeholder="e.g. report about a shared link" />
			</label>
			<button class="btn btn-primary" disabled={!readyt || busy} onclick={openGallery}>
				<Eye size={14} /> {busy ? 'Opening…' : 'Open gallery'}
			</button>
		</div>

		{#if error}
			<p class="mt-3 rounded-lg border border-danger/40 bg-danger/6 px-3 py-2 text-[12.5px] text-danger">{error}</p>
		{/if}

		{#if opened}
			<p class="mt-3 text-[12px] text-ink-2">
				{items.length} item{items.length === 1 ? '' : 's'} in <span class="font-medium text-ink">{chat?.title}</span>. Opening a file is logged
				separately.
			</p>
			<div class="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
				{#each items as item (item.messageId)}
					{@const Icon = kinds[item.kind] || FileText}
					<a
						href={fileHref(item)}
						target="_blank"
						rel="noopener noreferrer"
						class="group rounded-xl border border-rule bg-paper-3/40 p-2.5 transition-colors hover:border-rule-strong"
					>
						<div class="grid h-20 place-items-center rounded-lg bg-paper-2">
							<Icon size={20} strokeWidth={1.6} class="text-ink-3 transition-colors group-hover:text-accent" />
						</div>
						<p class="mt-2 truncate text-[11.5px] font-medium text-ink" title={item.name}>{item.name}</p>
						<p class="num mt-0.5 text-[10.5px] text-ink-3">{formatBytes(item.size)} · {item.postedAt?.slice(0, 10)}</p>
					</a>
				{:else}
					<p class="col-span-full py-6 text-center text-[12.5px] text-ink-2">Nothing here.</p>
				{/each}
			</div>
		{:else}
			<p class="mt-6 text-center text-[12.5px] text-ink-2">
				Pick a person, pick one of their chats, write why, then open the gallery.
			</p>
		{/if}
	</div>
</div>
