<script>
	import Logo from '#lib/components/Logo.svelte';
	import ThemeToggle from '#lib/components/ThemeToggle.svelte';
	import { page } from '$app/state';
	import { MessagesSquare, Star, HardDrive, LogOut, ShieldCheck } from 'lucide-svelte';

	let { data, children } = $props();

	const name = $derived(
		[data.user.firstName, data.user.lastName].filter(Boolean).join(' ') ||
			data.user.username ||
			data.account.displayName ||
			'Telegram user'
	);
	const initials = $derived(
		(() => {
			const parts = name.trim().split(/\s+/);
			return ((parts[0]?.[0] || 'T') + (parts[1]?.[0] || '')).toUpperCase();
		})()
	);

	const nav = $derived([
		{ href: '/chats', label: 'Chats', icon: MessagesSquare, count: data.chats },
		{ href: '/saved', label: 'Saved', icon: Star, count: data.saved },
		{ href: '/drive', label: 'Drive', icon: HardDrive, count: null },
		...(data.isAdmin ? [{ href: '/admin', label: 'Admin', icon: ShieldCheck, count: null }] : [])
	]);
	const isActive = (href) => page.url.pathname === href || page.url.pathname.startsWith(href + '/');

	async function signOut() {
		await fetch('/api/auth/logout', { method: 'POST' });
		location.href = '/';
	}
</script>

<svelte:head>
	<title>{data.account.displayName || data.user.username || 'TeleDrive'} · TeleDrive</title>
</svelte:head>

<div class="flex min-h-[100dvh] flex-col bg-paper">
	<header class="sticky top-0 z-30 border-b border-rule bg-paper/88 backdrop-blur">
		<div class="mx-auto flex h-16 w-full max-w-[80rem] items-center gap-3 px-4 sm:gap-5 sm:px-6">
			<a href="/chats" aria-label="TeleDrive" class="flex items-center"><Logo size={24} textClass="hidden text-[1rem] sm:inline" /></a>

			<nav class="flex flex-1 items-center gap-0.5 overflow-x-auto" aria-label="Sections">
				{#each nav as item}
					<a
						href={item.href}
						aria-current={isActive(item.href) ? 'page' : undefined}
						class="flex shrink-0 items-center gap-1.5 rounded-[9px] px-2.5 py-2 text-[13px] font-medium transition-colors {isActive(
							item.href
						)
							? 'bg-accent/12 text-ink'
							: 'text-ink-2 hover:bg-paper-3 hover:text-ink'}"
					>
						<item.icon size={15} strokeWidth={1.9} />
						{item.label}
						{#if item.count}
							<span class="num text-[11px]">{item.count}</span>
						{/if}
					</a>
				{/each}
			</nav>

			<div class="flex items-center gap-1.5">
				<ThemeToggle compact />
				<span class="hidden items-center gap-2 sm:flex">
					<span class="grid h-7 w-7 place-items-center rounded-full bg-accent text-[11px] font-semibold text-[var(--on-thread)]">
						{initials}
					</span>
					<span class="max-w-[9rem] truncate text-[12px] text-ink">{name}</span>
				</span>
				<button class="icon-btn h-8 w-8" onclick={signOut} title="Sign out" aria-label="Sign out">
					<LogOut size={14} />
				</button>
			</div>
		</div>
	</header>

	<main class="mx-auto w-full max-w-[80rem] flex-1 px-4 py-8 sm:px-6 sm:py-10">
		{@render children()}
	</main>
</div>
