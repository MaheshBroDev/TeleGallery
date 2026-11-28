<script>
	import { invalidateAll } from '$app/navigation';
	import { LoaderCircle, RefreshCw, ChevronRight, Ban, MessagesSquare } from 'lucide-svelte';
	import { formatDate } from '#lib/format.js';

	let { data } = $props();

	const chats = $derived(data.chats);
	let running = $state(false);
	let progress = $state({ processed: 0, total: 0 });
	let error = $state(null);

	const kindLabel = { channel: 'Channel', group: 'Group', user: 'Person', bot: 'Bot' };
	const available = $derived(chats.filter((chat) => !chat.unavailable).length);
	const blocked = $derived(chats.filter((chat) => chat.unavailable).length);

	function initials(title) {
		const parts = String(title || '?').trim().split(/\s+/);
		return ((parts[0]?.[0] || '?') + (parts[1]?.[0] || '')).toUpperCase();
	}

	async function fetchChats() {
		if (running) return;
		running = true;
		error = null;
		progress = { processed: 0, total: 0 };
		try {
			const started = await fetch('/api/tg/chats/fetch', { method: 'POST' });
			const startBody = await started.json().catch(() => ({}));
			if (!started.ok) throw new Error(startBody.error || 'That did not start. Try again.');
			const runId = startBody.runId;
			for (;;) {
				await new Promise((resolve) => setTimeout(resolve, 600));
				const res = await fetch(`/api/tg/chats/fetch?runId=${runId}`);
				const run = await res.json().catch(() => ({}));
				if (!res.ok) throw new Error(run.error || 'That stopped early. Try again.');
				progress = { processed: run.processed || 0, total: run.total || 0 };
				if (run.error) throw new Error(run.error);
				if (run.done) break;
			}
			await invalidateAll();
		} catch (err) {
			error = err.message;
		} finally {
			running = false;
		}
	}
</script>

<svelte:head><title>Chats · TeleDrive</title></svelte:head>

<div class="flex flex-wrap items-end justify-between gap-4">
	<div>
		<h1 class="display text-[clamp(1.9rem,3.4vw,2.6rem)] leading-none">Your chats</h1>
		<p class="mt-2 text-[13px] text-ink-2">
			{#if chats.length}
				{available} {available === 1 ? 'chat' : 'chats'} with something to browse{#if blocked}, {blocked} no longer available{/if}.
			{:else}
				Fetch the chats from your account to see what is inside them.
			{/if}
		</p>
	</div>
	<button class="btn btn-primary" onclick={fetchChats} disabled={running}>
		{#if running}
			<LoaderCircle size={14} class="animate-spin" /> Reading chats…
		{:else}
			<RefreshCw size={14} /> {chats.length ? 'Fetch again' : 'Fetch chats'}
		{/if}
	</button>
</div>

{#if running || progress.total}
	<div class="mt-5 rounded-[10px] border border-rule bg-paper-2 px-4 py-3">
		<div class="flex items-center justify-between text-[12px] text-ink-2">
			<span>{running ? 'Reading your chats' : 'Last fetch finished'}</span>
			<span class="num">{progress.processed} of {progress.total || '…'}</span>
		</div>
		<div
			class="mt-2 h-1.5 overflow-hidden rounded-full bg-paper-3"
			role="progressbar"
			aria-valuemin="0"
			aria-valuemax={progress.total || 1}
			aria-valuenow={progress.processed}
			aria-label="Chats read"
		>
			<div
				class="h-full rounded-full bg-accent transition-[width] duration-300"
				style="width: {progress.total ? Math.round((progress.processed / progress.total) * 100) : 8}%"
			></div>
		</div>
	</div>
{/if}

{#if error}
	<p role="alert" class="mt-5 border-l-2 border-danger bg-danger/8 px-3 py-2.5 text-[13px] text-danger">{error}</p>
{/if}

{#if !chats.length}
	<div class="mt-10 rounded-[14px] border border-dashed border-rule-strong px-6 py-16 text-center">
		<span class="mx-auto grid h-12 w-12 place-items-center rounded-full bg-accent/12 text-accent">
			<MessagesSquare size={20} strokeWidth={1.8} />
		</span>
		<p class="display mt-4 text-[1.3rem]">Nothing fetched yet</p>
		<p class="mx-auto mt-2 max-w-[26rem] text-[13px] leading-relaxed text-ink-2">
			When you fetch, the app reads the chats your account can see. Photos, clips, audio and files stay in Telegram.
		</p>
		<button class="btn btn-primary mt-5" onclick={fetchChats} disabled={running}>
			{#if running}<LoaderCircle size={14} class="animate-spin" /> Reading chats…{:else}<RefreshCw size={14} /> Fetch chats{/if}
		</button>
	</div>
{:else}
	<ul class="mt-7 divide-y divide-rule overflow-hidden rounded-[12px] border border-rule bg-paper-2">
		{#each chats as chat (chat.chatId)}
			{@const blockedChat = chat.unavailable}
			<li>
				{#if blockedChat}
					<div class="flex items-center gap-3 px-4 py-3.5" aria-disabled="true">
						<span class="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-paper-3 text-[11px] font-semibold text-ink">
							{initials(chat.title)}
						</span>
						<div class="min-w-0 flex-1">
							<p class="truncate text-[13.5px] font-medium text-ink-2">{chat.title}</p>
							<p class="mt-0.5 flex items-center gap-1.5 text-[11.5px] text-ink-2">
								<Ban size={10} /> {chat.unavailableReason || 'No longer available'}
							</p>
						</div>
					</div>
				{:else}
					<a href="/chats/{chat.chatId}" class="group flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-paper-3">
						<span class="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-accent text-[11px] font-semibold text-[var(--on-thread)]">
							{initials(chat.title)}
						</span>
						<div class="min-w-0 flex-1">
							<p class="truncate text-[13.5px] font-medium text-ink">{chat.title}</p>
							<p class="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11.5px] text-ink-2">
								<span>{kindLabel[chat.kind] || 'Chat'}</span>
								{#if chat.mediaCount > 0}
									<span aria-hidden="true">·</span>
									<span class="num">{chat.mediaCount}</span>
									<span>saved here</span>
								{/if}
								{#if chat.lastMessageAt}
									<span aria-hidden="true">·</span>
									<span>{formatDate(chat.lastMessageAt)}</span>
								{/if}
							</p>
						</div>
						<ChevronRight size={15} class="shrink-0 text-ink-2 transition-transform group-hover:translate-x-0.5" />
					</a>
				{/if}
			</li>
		{/each}
	</ul>
{/if}
