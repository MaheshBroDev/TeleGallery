<script>
	import { formatBytes } from '#lib/format.js';
	import { Users, HardDrive, MessagesSquare, ShieldOff, ArrowUpRight } from 'lucide-svelte';

	let { data } = $props();

	const s = $derived(data.stats);

	const cards = $derived([
		{ label: 'People', value: s.users, note: `${s.admins} admin · ${s.banned} suspended`, icon: Users, href: '/admin/users' },
		{ label: 'Stored', value: formatBytes(s.bytes), note: `${s.files} files · ${formatBytes(s.trashBytes)} in trash`, icon: HardDrive, href: '/admin/users' },
		{ label: 'Chats', value: s.chats, note: `${s.media} media indexed`, icon: MessagesSquare, href: '/admin/review' },
		{ label: 'Suspended', value: s.banned, note: s.banned ? 'sessions already revoked' : 'no one is blocked', icon: ShieldOff, href: '/admin/users?filter=banned' }
	]);

	const storageLabel = (mode) =>
		mode === 'telegram' ? 'In Telegram' : mode === 'mtproto' ? 'Per-account Telegram' : 'On this server';

	const funnel = $derived(s.funnel);
	const peak = $derived(Math.max(1, ...funnel.dailyVisits.map((d) => d.count)));
</script>

<svelte:head>
	<title>Administration · TeleDrive</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<section class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
	{#each cards as card}
		<a href={card.href} class="card group p-4 transition-colors hover:border-rule-strong">
			<div class="flex items-start justify-between">
				<span class="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-2">{card.label}</span>
				<card.icon size={15} strokeWidth={1.8} class="text-ink-2 transition-colors group-hover:text-accent" />
			</div>
			<p class="num mt-3 text-[1.65rem] leading-none tracking-[-0.02em] text-ink">{card.value}</p>
			<p class="mt-1.5 text-[12px] text-ink-2">{card.note}</p>
		</a>
	{/each}
</section>

<section class="mt-4 border border-rule bg-[var(--shell)]">
	<div class="flex flex-wrap items-baseline justify-between gap-2 border-b border-rule px-4 py-3">
		<h2 class="text-[13px] font-semibold text-ink">Visitor funnel, last 14 days</h2>
		<p class="text-[11.5px] text-ink-2">Counted without cookies, without a tracker, and without storing who visited</p>
	</div>

	<div class="grid divide-y divide-rule sm:grid-cols-4 sm:divide-x sm:divide-y-0">
		<div class="px-4 py-3">
			<p class="text-[11.5px] text-ink-2">Landing views</p>
			<p class="num mt-1 text-[1.4rem] leading-none text-ink">{funnel.visits}</p>
		</div>
		<div class="px-4 py-3">
			<p class="text-[11.5px] text-ink-2">Sign-in started</p>
			<p class="num mt-1 text-[1.4rem] leading-none text-ink">{funnel.starts}</p>
			<p class="num mt-1 text-[11px] text-ink-2">{funnel.startRate === null ? 'no visits yet' : funnel.startRate + '% of views'}</p>
		</div>
		<div class="px-4 py-3">
			<p class="text-[11.5px] text-ink-2">Sign-in finished</p>
			<p class="num mt-1 text-[1.4rem] leading-none text-ink">{funnel.done}</p>
			<p class="num mt-1 text-[11px] text-ink-2">{funnel.doneRate === null ? 'none started' : funnel.doneRate + '% of starts'}</p>
		</div>
		<div class="px-4 py-3">
			<p class="text-[11.5px] text-ink-2">End to end</p>
			<p class="num mt-1 text-[1.4rem] leading-none text-ink">{funnel.endToEnd === null ? '—' : funnel.endToEnd + '%'}</p>
			<p class="num mt-1 text-[11px] text-ink-2">{funnel.loginViews} login views · {funnel.connectViews} connect views</p>
		</div>
	</div>

	<div class="border-t border-rule px-4 py-3">
		<div class="flex items-end gap-1" aria-hidden="true">
			{#each funnel.dailyVisits as day}
				<div class="flex flex-1 flex-col justify-end gap-0.5" title="{day.day}: {day.count} views">
					<div class="rounded-sm bg-accent/25" style="height:{Math.round((day.count / peak) * 34) + 2}px"></div>
				</div>
			{/each}
		</div>
		<div class="mt-1.5 flex justify-between text-[10.5px] text-ink-2">
			<span>{funnel.dailyVisits[0]?.day.slice(5)}</span>
			<span>{funnel.dailyVisits.at(-1)?.day.slice(5)}</span>
		</div>
	</div>
</section>

<div class="mt-4 grid gap-4 lg:grid-cols-[1.15fr_1fr]">
	<section class="card p-4">
		<div class="flex items-baseline justify-between">
			<h2 class="text-[13px] font-semibold text-ink">Last 24 hours</h2>
			<span class="text-[11.5px] text-ink-2">
				{s.logins24h} sign-ins · {s.uploads24h} uploads
			</span>
		</div>
		{#if data.actions.length}
			<ul class="mt-3 divide-y divide-rule">
				{#each data.actions.slice(0, 10) as row}
					<li class="flex items-center justify-between gap-3 py-2">
						<span class="min-w-0 truncate font-mono text-[12px] text-ink">{row.action}</span>
						<span class="num shrink-0 text-[12px] text-ink-2">{row.count}</span>
					</li>
				{/each}
			</ul>
		{:else}
			<p class="mt-3 text-[12.5px] text-ink-2">No activity recorded yet.</p>
		{/if}
	</section>

	<section class="card p-4">
		<h2 class="text-[13px] font-semibold text-ink">Where the bytes live</h2>
		<ul class="mt-3 space-y-2">
			{#each s.storage as row}
				<li class="flex items-center justify-between gap-3">
					<span class="text-[12.5px] text-ink-2">{storageLabel(row.mode)}</span>
					<span class="num text-[12.5px] text-ink">{formatBytes(row.bytes)} <span class="text-ink-2">· {row.count}</span></span>
				</li>
			{:else}
				<li class="text-[12.5px] text-ink-2">Nothing stored yet.</li>
			{/each}
		</ul>
		<div class="mt-4 border-t border-rule pt-3">
			<p class="text-[12px] text-ink-2">
				{s.accounts} connected account{s.accounts === 1 ? '' : 's'} · {s.sessions} active session{s.sessions === 1 ? '' : 's'}
			</p>
		</div>
	</section>
</div>

<section class="card mt-4">
	<div class="flex items-baseline justify-between px-4 pt-4">
		<h2 class="text-[13px] font-semibold text-ink">Recent activity</h2>
		<a href="/admin/audit" class="flex items-center gap-1 text-[12px] font-medium text-accent-ink hover:underline">
			Full log <ArrowUpRight size={13} />
		</a>
	</div>
	{#if data.recent.length}
		<ul class="mt-2 divide-y divide-rule px-4 pb-2">
			{#each data.recent as entry}
				<li class="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-2">
					<span class="flex min-w-0 items-baseline gap-2">
						<span class="font-mono text-[11.5px] text-ink">{entry.action}</span>
						{#if entry.subject}<span class="truncate text-[12px] text-ink-2">{entry.subject}</span>{/if}
					</span>
					<span class="num shrink-0 text-[11.5px] text-ink-2">{entry.createdAt.slice(0, 16).replace('T', ' ')}</span>
				</li>
			{/each}
		</ul>
	{:else}
		<p class="px-4 pb-4 pt-3 text-[12.5px] text-ink-2">Nothing yet.</p>
	{/if}
</section>
