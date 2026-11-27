<script>
	import { Star, Image as ImageIcon, Video, Music, FileText, Archive, Ban } from 'lucide-svelte';
	import { formatBytes, formatDate } from '#lib/format.js';

	let { item, onToggle, chatTitle = null } = $props();

	const icons = { image: ImageIcon, video: Video, audio: Music, document: FileText, archive: Archive };
	const labels = { image: 'Photo', video: 'Video', audio: 'Audio', document: 'File', archive: 'Archive' };
	const Icon = $derived(icons[item.kind] || FileText);
	const label = $derived(labels[item.kind] || 'File');
</script>

<div
	class="group relative overflow-hidden rounded-[12px] border border-rule bg-paper-2 transition-colors {item.available
		? 'hover:border-rule-strong'
		: 'opacity-70'}"
	role="group"
	aria-disabled={item.available ? undefined : 'true'}
	data-kind={item.kind}
	data-available={item.available ? 'yes' : 'no'}
	data-message={item.messageId}
>
	<div class="relative aspect-[4/3] overflow-hidden bg-paper-3">
		{#if item.thumb}
			<img
				src={item.thumb}
				alt=""
				loading="lazy"
				class="h-full w-full object-cover {item.available ? '' : 'grayscale'}"
			/>
		{:else}
			<div class="flex h-full w-full items-center justify-center text-ink-3">
				<Icon size={26} strokeWidth={1.5} />
			</div>
		{/if}

		{#if !item.available}
			<span
				class="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-ink/80 px-2 py-1 text-[10.5px] font-medium text-paper"
			>
				<Ban size={10} strokeWidth={2.2} /> Unavailable
			</span>
		{/if}

		<button
			type="button"
			class="icon-btn absolute right-1.5 top-1.5 h-7 w-7 bg-paper-2/90 backdrop-blur"
			aria-pressed={item.favorite}
			aria-label={item.favorite ? 'Remove from saved' : 'Save to favorites'}
			onclick={() => onToggle?.(item)}
		>
			<Star size={13} class={item.favorite ? 'text-accent' : 'text-ink-2'} fill={item.favorite ? 'currentColor' : 'none'} />
		</button>
	</div>

	<div class="px-3 py-2.5">
		<p class="truncate text-[12.5px] font-medium text-ink" title={item.name}>{item.name}</p>
		<p class="mt-0.5 flex items-center gap-1.5 text-[11px] text-ink-2">
			<span>{label}</span>
			<span aria-hidden="true">·</span>
			<span class="num">{formatBytes(item.size)}</span>
			<span aria-hidden="true">·</span>
			<span>{formatDate(item.postedAt)}</span>
		</p>
		{#if chatTitle}
			<p class="mt-0.5 truncate text-[11px] text-ink-2">{chatTitle}</p>
		{/if}
	</div>
</div>
