<script>
	import FilterBar from '#lib/components/tg/FilterBar.svelte';
	import MediaBrowser from '#lib/components/tg/MediaBrowser.svelte';
	import { Star } from 'lucide-svelte';

	let { data } = $props();
	const endpoint = $derived(`/api/tg/saved?filter=${data.filter}&order=${data.order}`);
</script>

<svelte:head><title>Saved · TeleDrive</title></svelte:head>

<header>
	<h1 class="display text-[clamp(1.9rem,3.4vw,2.6rem)] leading-none">Saved</h1>
	<p class="mt-2 text-[13px] text-ink-2">
		{#if data.total}
			{data.total} {data.total === 1 ? 'file' : 'files'} you marked as important.
		{:else}
			Mark a file as important and it will wait here.
		{/if}
	</p>
</header>

{#if !data.total}
	<div class="mt-8 rounded-[14px] border border-dashed border-rule-strong px-6 py-16 text-center">
		<span class="mx-auto grid h-12 w-12 place-items-center rounded-full bg-accent/12 text-accent">
			<Star size={19} strokeWidth={1.8} />
		</span>
		<p class="display mt-4 text-[1.25rem]">Nothing saved yet</p>
		<p class="mx-auto mt-2 max-w-[24rem] text-[13px] leading-relaxed text-ink-2">
			Open a chat, then tap the star on anything you want to keep close.
		</p>
		<a class="btn btn-primary mt-5" href="/chats">Browse chats</a>
	</div>
{:else}
	<div class="mt-6">
		<FilterBar basePath="/saved" filter={data.filter} order={data.order} showOrder={false} />
	</div>
	<div class="mt-5">
		{#key data.filter + data.order}
			<MediaBrowser
				endpoint={endpoint}
				initialItems={data.items}
				initialCursor={data.nextCursor}
				chatTitles={data.chatTitles}
				removeOnUnsave={true}
			/>
		{/key}
	</div>
{/if}
