<script>
	import FilterBar from '#lib/components/tg/FilterBar.svelte';
	import MediaBrowser from '#lib/components/tg/MediaBrowser.svelte';
	import { ChevronRight, Ban } from 'lucide-svelte';

	let { data } = $props();
	let freshCounts = $state({ key: null, counts: null });
	const basePath = $derived(`/chats/${data.chat.chatId}`);
	const kindLabel = $derived(
		{ channel: 'Channel', group: 'Group', user: 'Person', bot: 'Bot' }[data.chat.kind] || 'Chat'
	);
	const endpoint = $derived(`/api/tg/chats/${data.chat.chatId}/media?filter=${data.filter}&order=${data.order}`);
	const countsKey = $derived(`${data.chat.chatId}:${data.filter}:${data.order}`);
	const counts = $derived(freshCounts.key === countsKey ? freshCounts.counts : data.counts);
</script>

<svelte:head><title>{data.chat.title} · TeleDrive</title></svelte:head>

<nav class="flex items-center gap-1.5 text-[12px] text-ink-2" aria-label="Breadcrumb">
	<a href="/chats" class="hover:text-ink">Chats</a>
	<ChevronRight size={11} aria-hidden="true" />
	<span class="truncate text-ink-2">{data.chat.title}</span>
</nav>

<header class="mt-3 flex flex-wrap items-end justify-between gap-3">
	<div>
		<h1 class="display text-[clamp(1.8rem,3.2vw,2.4rem)] leading-none">{data.chat.title}</h1>
		<p class="mt-2 flex flex-wrap items-center gap-1.5 text-[12.5px] text-ink-2">
			<span>{kindLabel}</span>
			{#if data.chat.username}<span aria-hidden="true">·</span><span>@{data.chat.username}</span>{/if}
			{#if counts.all > 0}
				<span aria-hidden="true">·</span><span class="num">{counts.all}</span><span>saved here</span>
			{/if}
		</p>
	</div>
</header>

{#if data.blocked}
	<div class="mt-8 flex items-start gap-3 rounded-[12px] border border-rule bg-paper-2 px-5 py-6">
		<Ban size={16} class="mt-0.5 shrink-0 text-ink-2" />
		<div>
			<p class="text-[14px] text-ink">This chat is unavailable</p>
			<p class="mt-1 text-[12.5px] leading-relaxed text-ink-2">{data.blocked}</p>
			<a class="btn btn-ghost mt-4" href="/chats">Back to chats</a>
		</div>
	</div>
{:else}
	<div class="mt-6">
		<FilterBar {basePath} filter={data.filter} order={data.order} {counts} />
	</div>

	<div class="mt-5">
		{#key data.chat.chatId + data.filter + data.order}
			<MediaBrowser
				endpoint={endpoint}
				initialItems={data.items}
				initialCursor={data.nextCursor}
				stale={data.stale}
				onCounts={(next) => (freshCounts = { key: countsKey, counts: next })}
			/>
		{/key}
	</div>
{/if}
