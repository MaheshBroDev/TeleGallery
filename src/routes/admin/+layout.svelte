<script>
	import Logo from '#lib/components/Logo.svelte';
	import ThemeToggle from '#lib/components/ThemeToggle.svelte';
	import { page } from '$app/state';
	import { LayoutDashboard, Users, ScrollText, Eye, ArrowLeft } from 'lucide-svelte';

	let { data, children } = $props();

	const tabs = [
		{ href: '/admin', label: 'Overview', icon: LayoutDashboard },
		{ href: '/admin/users', label: 'People', icon: Users },
		{ href: '/admin/audit', label: 'Activity', icon: ScrollText },
		{ href: '/admin/review', label: 'Review', icon: Eye }
	];
	const active = (href) => page.url.pathname === href || page.url.pathname.startsWith(href + '/');
</script>

<svelte:head>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<div class="flex min-h-[100dvh] flex-col bg-paper">
	<header class="sticky top-0 z-30 border-b border-rule bg-paper/88 backdrop-blur">
		<div class="mx-auto flex h-16 w-full max-w-[80rem] items-center gap-4 px-4 sm:px-6">
			<a href="/admin" aria-label="Administration" class="flex items-center"><Logo size={22} textClass="hidden sm:inline" /></a>
			<span class="hidden rounded-full bg-warn/12 px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-warn sm:inline">
				Operations
			</span>
			<div class="ml-auto flex items-center gap-2">
				<a href="/chats" class="flex items-center gap-1.5 text-[12.5px] text-ink-2 hover:text-ink">
					<ArrowLeft size={13} /> <span class="hidden sm:inline">Back to the drive</span>
				</a>
				<ThemeToggle compact />
			</div>
		</div>
	</header>

	<main class="mx-auto w-full max-w-[80rem] flex-1 px-4 py-8 sm:px-6">
		<div class="flex flex-col gap-6">
			<header class="flex flex-wrap items-end justify-between gap-3">
				<div>
					<p class="text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-3">Operations</p>
					<h1 class="display mt-1 text-[1.75rem] leading-tight tracking-[-0.02em] text-ink">Administration</h1>
					<p class="mt-1.5 max-w-[42rem] text-[13px] text-ink-2">
						Signed in as {data.admin.name}. Every look at someone else’s files here is written to the log with your reason.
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
	</main>
</div>
