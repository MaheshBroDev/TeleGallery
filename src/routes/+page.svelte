<script>
	import Logo from '#lib/components/Logo.svelte';
	import ThemeToggle from '#lib/components/ThemeToggle.svelte';
	import { ArrowRight, Folder, Lock } from 'lucide-svelte';

	let { data } = $props();

	const folders = ['Contracts', 'Photos', 'Receipts'];
</script>

<svelte:head>
	<title>{data.siteName} · Private drive</title>
</svelte:head>

<div class="flex min-h-[100dvh] flex-col bg-paper">
	<header class="mx-auto flex h-20 w-full max-w-[78rem] shrink-0 items-center justify-between px-6 sm:px-10">
		<a href="/" aria-label="{data.siteName} home"><Logo /></a>
		<ThemeToggle />
	</header>

	<main class="mx-auto flex w-full max-w-[78rem] flex-1 flex-col px-0 lg:flex-row">
		<section class="flex flex-1 items-center px-6 py-10 sm:px-10 lg:py-0">
			<div class="w-full max-w-[33rem]">
				<h1 class="display text-[clamp(2.5rem,5.4vw,4.4rem)] leading-[0.98] tracking-[-0.03em] text-ink">
					Everything you keep,<br />in one private chat.
				</h1>

				<p class="mt-6 max-w-[28rem] text-[16px] leading-[1.65] text-ink-2">
					Sign in with Telegram. Upload once, find it anywhere, and share only what you choose.
				</p>

				<a
					href="/connect"
					class="cta group mt-9 flex h-14 w-full max-w-[20rem] items-center justify-between rounded-full pl-6 pr-2 text-[15px] font-medium transition-transform duration-150 active:scale-[0.99]"
				>
					<span>Continue with Telegram</span>
					<span class="cta-disc grid h-10 w-10 place-items-center rounded-full transition-transform duration-200 group-hover:translate-x-0.5">
						<ArrowRight size={17} strokeWidth={2} />
					</span>
				</a>

				<p class="mt-6 flex items-center gap-2 text-[12.5px] text-ink-2">
					<Lock size={13} strokeWidth={1.8} class="text-accent" />
					No password. No public profile.
				</p>
			</div>
		</section>

		<aside class="vault relative hidden w-[46%] shrink-0 lg:block" aria-hidden="true">
			<div class="flex h-full flex-col justify-center px-12 xl:px-16">
				<p class="text-[11px] font-semibold uppercase tracking-[0.16em] vault-quiet">Your chat</p>

				<div class="relative mt-7 pl-10">
					<span class="absolute bottom-3 left-[7px] top-3 border-l border-dashed vault-rule"></span>

					{#each folders as folder}
						<div class="relative flex items-center gap-3 py-3.5">
							<span class="absolute -left-10 grid h-4 w-4 place-items-center rounded-full vault-node">
								<span class="h-1.5 w-1.5 rounded-full bg-[var(--vault-accent)]"></span>
							</span>
							<Folder size={15} strokeWidth={1.6} class="vault-quiet" />
							<span class="text-[14px]">{folder}</span>
						</div>
					{/each}

					<div class="relative flex items-center gap-3 py-3.5">
						<span class="absolute -left-10 grid h-4 w-4 place-items-center rounded-full vault-node">
							<span class="h-1.5 w-1.5 rounded-full bg-[var(--vault-accent)]"></span>
						</span>
						<Lock size={14} strokeWidth={1.8} class="vault-accent" />
						<span class="text-[14px]">Only you</span>
					</div>
				</div>
			</div>
		</aside>
	</main>

	<footer
		class="mx-auto flex w-full max-w-[78rem] shrink-0 items-center justify-between px-6 py-6 text-[11.5px] text-ink-2 sm:px-10"
	>
		<span>{data.siteName}</span>
		<span>Private access</span>
	</footer>
</div>
