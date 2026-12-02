<script>
	import { onMount } from 'svelte';
	import MediaTile from './MediaTile.svelte';
	import MediaViewer from './MediaViewer.svelte';
	import { LoaderCircle } from 'lucide-svelte';

	let {
		endpoint,
		initialItems = [],
		initialCursor = null,
		chatTitles = null,
		removeOnUnsave = false,
		stale = false,
		onCounts = null
	} = $props();

	const seed = $derived([...initialItems]);
	let refreshed = $state(null);
	let added = $state([]);
	let nextCursor = $state(undefined);
	let favs = $state(new Map());
	let hidden = $state(new Set());
	let loading = $state(false);
	let error = $state(null);
	let openItem = $state(null);
	let refreshing = $state(false);
	let checked = $state(false);
	let refreshFailed = $state(false);

	const busy = $derived(refreshing || (stale && !checked && !refreshFailed));
	const key = (item) => item.chatId + ':' + item.messageId;
	const cursor = $derived(nextCursor === undefined ? initialCursor : nextCursor);
	const items = $derived(
		[...(refreshed ?? seed), ...added]
			.map((item) => (favs.has(key(item)) ? { ...item, favorite: favs.get(key(item)) } : item))
			.filter((item) => !hidden.has(key(item)))
	);

	onMount(() => {
		if (stale) refresh();
	});

	async function refresh() {
		refreshing = true;
		refreshFailed = false;
		try {
			const url = new URL(endpoint, location.origin);
			url.searchParams.set('fresh', '1');
			const res = await fetch(url);
			const body = await res.json().catch(() => ({}));
			if (!res.ok || !Array.isArray(body.items)) throw new Error(body.error || 'That did not refresh.');
			if (body.counts) onCounts?.(body.counts);
			if (added.length || loading) return;
			refreshed = body.items;
			nextCursor = body.nextCursor ?? null;
		} catch {
			refreshFailed = true;
		} finally {
			checked = true;
			refreshing = false;
		}
	}

	async function toggle(item) {
		const next = !(favs.has(key(item)) ? favs.get(key(item)) : item.favorite);
		try {
			const res = await fetch(`/api/tg/media/${item.chatId}/${item.messageId}`, {
				method: 'PATCH',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ favorite: next })
			});
			const body = await res.json().catch(() => ({}));
			if (!res.ok) throw new Error(body.error || 'That did not save. Try again.');
			favs = new Map(favs).set(key(item), next);
			if (removeOnUnsave && !next) hidden = new Set(hidden).add(key(item));
			error = null;
		} catch (err) {
			error = err.message;
		}
	}

	async function loadMore() {
		if (!cursor || loading) return;
		loading = true;
		error = null;
		try {
			const url = new URL(endpoint, location.origin);
			url.searchParams.set('cursor', cursor);
			const res = await fetch(url);
			const body = await res.json().catch(() => ({}));
			if (!res.ok) throw new Error(body.error || 'That did not load. Try again.');
			if (body.counts) onCounts?.(body.counts);
			const seen = new Set([...(refreshed ?? seed), ...added].map(key));
			const incoming = (body.items || []).filter((item) => !seen.has(key(item)));
			if (!incoming.length) {
				nextCursor = null;
				return;
			}
			added = [...added, ...incoming];
			nextCursor = body.nextCursor ?? null;
		} catch (err) {
			error = err.message;
		} finally {
			loading = false;
		}
	}
</script>

{#if stale && (busy || refreshFailed)}
	<div role="status" class="mb-3 flex flex-wrap items-center gap-2 rounded-[10px] border border-rule bg-paper-2 px-3 py-2 text-[11.5px] text-ink-2">
		{#if busy}
			<LoaderCircle size={12} class="animate-spin" /> Checking Telegram for newer media…
		{:else}
			<span>Showing the saved copy.</span>
			<button type="button" class="inline-flex min-h-6 items-center px-1 text-accent underline underline-offset-4" onclick={refresh}>Retry</button>
		{/if}
	</div>
{/if}

{#if items.length}
	<div class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
		{#each items as item (key(item))}
			<MediaTile {item} onToggle={toggle} onOpen={(picked) => (openItem = picked)} chatTitle={chatTitles ? (chatTitles[item.chatId] ?? null) : null} />
		{/each}
	</div>

	<div class="mt-6 flex flex-col items-center gap-2">
		{#if cursor}
			<button class="btn btn-ghost px-5" onclick={loadMore} disabled={loading}>
				{#if loading}
					<LoaderCircle size={14} class="animate-spin" /> Loading…
				{:else}
					Load more
				{/if}
			</button>
		{:else if !busy && !refreshFailed}
			<p class="text-[11.5px] text-ink-2">That is everything here.</p>
		{/if}
		{#if error}
			<p role="alert" class="text-[12px] text-danger">{error}</p>
		{/if}
	</div>
{:else}
	<div class="rounded-[12px] border border-dashed border-rule-strong px-6 py-14 text-center">
		<p class="text-[14px] text-ink">{error ? 'That did not load' : 'Nothing of this kind here yet.'}</p>
		<p class="mt-1 text-[11.5px] text-ink-2">{error ?? 'Try another type, or switch back to everything.'}</p>
	</div>
{/if}

{#if openItem}
	<MediaViewer item={openItem} onClose={() => (openItem = null)} />
{/if}
