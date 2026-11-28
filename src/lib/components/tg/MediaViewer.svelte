<script>
	import { X, Download, FileText, Image as ImageIcon, Video, Music, Archive, Ban } from 'lucide-svelte';
	import { formatBytes, formatDate } from '#lib/format.js';

	let { item, onClose } = $props();

	const icons = { image: ImageIcon, video: Video, audio: Music, document: FileText, archive: Archive };
	const labels = { image: 'Photo', video: 'Video', audio: 'Audio', document: 'File', archive: 'Archive' };
	const Icon = $derived(icons[item.kind] || FileText);
	const label = $derived(labels[item.kind] || 'File');
	const file = $derived(`/api/tg/media/${item.chatId}/${item.messageId}/file`);
	const preview = $derived(`${file}?inline=1`);
	const thumb = $derived(`/api/tg/media/${item.chatId}/${item.messageId}/thumb`);
	const canPreview = $derived(item.available && ['image', 'video', 'audio'].includes(item.kind));
</script>

<svelte:window
	onkeydown={(event) => {
		if (event.key === 'Escape') onClose();
	}}
/>

<div
	class="fixed inset-0 z-50 flex flex-col bg-[color:var(--ink)]/92 px-3 py-3 backdrop-blur-sm sm:px-6 sm:py-5"
	role="dialog"
	aria-modal="true"
	aria-label={item.name}
>
	<div class="flex items-center gap-3">
		<div class="min-w-0 flex-1">
			<p class="truncate text-[13.5px] font-medium text-[color:var(--paper)]">{item.name}</p>
			<p class="num mt-0.5 text-[11px] text-[color:var(--paper)]/65">
				{label} · {formatBytes(item.size)} · {formatDate(item.postedAt)}
			</p>
		</div>
		{#if item.available}
			<a
				href="{file}?download=1"
				class="inline-flex h-9 items-center gap-1.5 rounded-full border border-[color:var(--paper)]/25 px-3.5 text-[12px] font-medium text-[color:var(--paper)] hover:bg-[color:var(--paper)]/10"
				download
			>
				<Download size={13} strokeWidth={1.8} /> Download
			</a>
		{/if}
		<button
			type="button"
			class="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[color:var(--paper)]/25 text-[color:var(--paper)] hover:bg-[color:var(--paper)]/10"
			aria-label="Close"
			onclick={onClose}
		>
			<X size={15} strokeWidth={1.8} />
		</button>
	</div>

	<div class="mt-3 flex min-h-0 flex-1 items-center justify-center">
		{#if !item.available}
			<div class="flex flex-col items-center gap-2 text-center">
				<Ban size={22} class="text-[color:var(--paper)]/70" strokeWidth={1.5} />
				<p class="text-[13px] text-[color:var(--paper)]">This file is no longer available</p>
				<p class="text-[11.5px] text-[color:var(--paper)]/60">It was removed in Telegram, or the chat left your account.</p>
			</div>
		{:else if item.kind === 'image'}
			<img
				src={preview}
				alt={item.name}
				class="max-h-full max-w-full rounded-[10px] object-contain shadow-2xl"
				decoding="async"
			/>
		{:else if item.kind === 'video'}
			<video
				src={preview}
				poster={item.hasThumb === false ? undefined : thumb}
				controls
				autoplay
				playsinline
				preload="metadata"
				class="max-h-full w-full max-w-4xl rounded-[10px] bg-black shadow-2xl"
			></video>
		{:else if item.kind === 'audio'}
			<div class="flex w-full max-w-md flex-col items-center gap-4">
				<img src={thumb} alt="" class="h-40 w-40 rounded-[12px] object-cover" />
				<audio src={preview} controls autoplay class="w-full"></audio>
			</div>
		{:else}
			<div class="flex flex-col items-center gap-3 text-center">
				<Icon size={30} class="text-[color:var(--paper)]/75" strokeWidth={1.4} />
				<p class="text-[13px] text-[color:var(--paper)]">{item.name}</p>
				<p class="text-[11.5px] text-[color:var(--paper)]/60">This kind opens after you download it.</p>
			</div>
		{/if}
	</div>

	{#if canPreview}
		<p class="mt-2 text-center text-[10.5px] text-[color:var(--paper)]/45">
			Streamed from your own Telegram account as you watch.
		</p>
	{/if}
</div>
