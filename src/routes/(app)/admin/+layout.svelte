<script>
	import { page } from '$app/state';
	import { LayoutDashboard, Users, ScrollText, Eye } from 'lucide-svelte';

	let { data, children } = $props();

	const tabs = [
		{ href: '/admin', label: 'Overview', icon: LayoutDashboard },
		{ href: '/admin/users', label: 'People', icon: Users },
		{ href: '/admin/audit', label: 'Activity', icon: ScrollText },
		{ href: '/admin/review', label: 'Review', icon: Eye }
	];
	const active = (href) => page.url.pathname === href || page.url.pathname.startsWith(href + '/');
</script>

<div class="flex flex-col gap-6">
	<header class="flex flex-wrap items-end justify-between gap-3">
		<div>
			<p class="text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-3">Operations</p>
			<h1 class="display mt-1 text-[1.75rem] leading-tight tracking-[-0.02em] text-ink">Administration</h1>
			<p class="mt-1.5 text-[13px] text-ink-2">
				Signed in as {data.adminName}. Every look at someone else’s files here is written to the log with your reason.
			</p>
		</div>
		<nav class="flex flex-wrap gap-1 rounded-xl border border-rule bg-paper-3/60 p-1" aria-label="Admin sections">
			{#each tabs as tab}
				<a
					href={tab.href}
					aria-current={active(tab.href) ? 'page' : undefined}
					class="flex items-center gap-1.5 rounded-[9px] px-3 py-1.5 text-[12.5px] font-medium transition-colors {active(
						tab.href
					)
						? 'bg-paper text-ink shadow-[0_1px_2px_rgba(19,33,31,0.08)]'
						: 'text-ink-2 hover:text-ink'}"
				>
					<tab.icon size={14} strokeWidth={1.9} />
					{tab.label}
				</a>
			{/each}
		</nav>
	</header>

	{@render children()}
</div>
