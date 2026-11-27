<script>
	let { basePath, filter, order, counts = null, showOrder = true } = $props();

	const filters = [
		{ key: 'all', label: 'Everything' },
		{ key: 'image', label: 'Photos' },
		{ key: 'video', label: 'Videos' },
		{ key: 'audio', label: 'Audio' },
		{ key: 'document', label: 'Files' },
		{ key: 'archive', label: 'Archives' }
	];

	function href(nextFilter, nextOrder = order) {
		const params = new URLSearchParams();
		if (nextFilter !== 'all') params.set('filter', nextFilter);
		if (nextOrder !== 'desc') params.set('order', nextOrder);
		const query = params.toString();
		return query ? `${basePath}?${query}` : basePath;
	}
</script>

<div class="flex flex-wrap items-center justify-between gap-3">
	<div class="-mx-1 flex max-w-full gap-1 overflow-x-auto px-1 pb-1" role="group" aria-label="Filter by type">
		{#each filters as item}
			<a
				href={href(item.key)}
				aria-current={filter === item.key ? 'page' : undefined}
				class="shrink-0 rounded-full border px-3 py-1.5 text-[12px] font-medium transition-colors {filter === item.key
					? 'border-accent bg-accent text-[var(--on-thread)]'
					: 'border-rule text-ink-2 hover:border-rule-strong hover:text-ink'}"
			>
				{item.label}
				{#if counts && counts[item.key] > 0}
					<span class="ml-1 num text-[11px]">{counts[item.key]}</span>
				{/if}
			</a>
		{/each}
	</div>

	{#if showOrder}
		<div class="flex items-center gap-1 rounded-full border border-rule p-0.5" role="group" aria-label="Order">
			<a
				href={href(filter, 'desc')}
				aria-current={order === 'desc' ? 'page' : undefined}
				class="rounded-full px-2.5 py-1 text-[11.5px] font-medium transition-colors {order === 'desc'
					? 'bg-ink text-paper'
					: 'text-ink-2 hover:text-ink'}">Newest</a
			>
			<a
				href={href(filter, 'asc')}
				aria-current={order === 'asc' ? 'page' : undefined}
				class="rounded-full px-2.5 py-1 text-[11.5px] font-medium transition-colors {order === 'asc'
					? 'bg-ink text-paper'
					: 'text-ink-2 hover:text-ink'}">Oldest</a
			>
		</div>
	{/if}
</div>
