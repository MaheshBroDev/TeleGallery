<script>
	import Logo from '#lib/components/Logo.svelte';
	import TelegramLogin from '#lib/components/TelegramLogin.svelte';
	import ThemeToggle from '#lib/components/ThemeToggle.svelte';
	import { page } from '$app/state';
	import { ArrowLeft, Folder, Lock, LoaderCircle, Star, Trash2 } from 'lucide-svelte';

	let { data } = $props();
	let busy = $state(false);
	let error = $state(null);

	$effect(() => {
		if (data.error) error = data.error;
	});

	const messages = {
		invalid_signature: 'That sign-in could not be verified. Try again.',
		telegram_not_configured: 'Sign-in is not available right now. Ask the person who invited you.',
		suspended:
			'This account is suspended, so it cannot sign in. If you think that is a mistake, contact the person who runs this drive.'
	};

	const rooms = [
		{ label: 'My Drive', icon: Folder },
		{ label: 'Starred', icon: Star },
		{ label: 'Trash', icon: Trash2 }
	];

	async function demoLogin() {
		busy = true;
		try {
			const res = await fetch('/api/auth/demo', { method: 'POST' });
			if (!res.ok) throw new Error();
			location.href = data.next;
		} catch {
			error = 'That did not work. Try again in a moment.';
			busy = false;
		}
	}
</script>

<svelte:head>
	<title>Sign in · {data.siteName}</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<div class="flex min-h-[100dvh] flex-col bg-paper">
	<header class="mx-auto flex h-20 w-full max-w-[78rem] shrink-0 items-center justify-between px-6 sm:px-10">
		<a
			href="/"
			class="flex min-h-11 min-w-11 items-center justify-center gap-2 text-[13px] text-ink-2 transition-colors hover:text-ink"
		>
			<ArrowLeft size={14} strokeWidth={2} />
			<span class="hidden sm:inline">Back</span>
		</a>
		<a href="/" class="flex min-h-11 items-center" aria-label="{data.siteName} home"><Logo /></a>
		<ThemeToggle />
	</header>

	<main class="mx-auto flex w-full max-w-[78rem] flex-1 flex-col px-0 lg:flex-row">
		<section class="flex flex-1 items-center px-6 py-10 sm:px-10 lg:py-0">
			<div class="w-full max-w-[26rem]">
				<h1 class="display text-[clamp(2.4rem,4.6vw,3.4rem)] leading-none tracking-[-0.03em] text-ink">
					Sign in
				</h1>
				<p class="mt-4 text-[15px] leading-[1.65] text-ink-2">
					Use the Telegram account that should hold your files. There is nothing to create.
				</p>

				{#if error}
					<p
						role="alert"
						class="mt-6 border-l-2 border-danger bg-danger/8 px-3 py-2.5 text-[13px] leading-relaxed text-danger"
					>
						{messages[error] || 'Something went wrong. Try again.'}
					</p>
				{/if}

				<div class="mt-8">
					<TelegramLogin
						enabled={data.telegramLoginEnabled}
						botUsername={data.botUsername}
						authUrl={`${page.url.origin}/api/auth/telegram`}
					/>
				</div>

				{#if data.demoLogin}
					<div class="my-6 flex items-center gap-3">
						<span class="h-px flex-1 bg-rule"></span>
						<span class="text-[12px] text-ink-2">or</span>
						<span class="h-px flex-1 bg-rule"></span>
					</div>
					<button class="btn btn-ghost w-full py-3" onclick={demoLogin} disabled={busy}>
						{#if busy}
							<LoaderCircle size={14} class="animate-spin" /> Opening your drive…
						{:else}
							Try a demo drive
						{/if}
					</button>
					<p class="mt-2.5 text-[12px] leading-relaxed text-ink-2">
						A separate, empty drive, so you can look around first.
					</p>
				{/if}
			</div>
		</section>

		<aside class="vault relative hidden w-[46%] shrink-0 lg:block" aria-hidden="true">
			<div class="flex h-full flex-col justify-center px-12 xl:px-16">
				<div class="relative pl-10">
					<span class="absolute bottom-3 left-[7px] top-3 border-l border-dashed vault-rule"></span>

					{#each rooms as room}
						<div class="relative flex items-center gap-3 py-3.5">
							<span class="absolute -left-10 grid h-4 w-4 place-items-center rounded-full vault-node">
								<span class="h-1.5 w-1.5 rounded-full bg-[var(--vault-accent)]"></span>
							</span>
							<room.icon size={15} strokeWidth={1.6} class="vault-quiet" />
							<span class="text-[14px]">{room.label}</span>
						</div>
					{/each}

					<div class="relative flex items-center gap-3 py-3.5">
						<span class="absolute -left-10 grid h-4 w-4 place-items-center rounded-full vault-node">
							<span class="h-1.5 w-1.5 rounded-full bg-[var(--vault-accent)]"></span>
						</span>
						<Lock size={14} strokeWidth={1.8} class="vault-accent" />
						<span class="text-[14px]">No ads or trackers</span>
					</div>
				</div>
			</div>
		</aside>
	</main>

	<footer
		class="mx-auto flex w-full max-w-[78rem] shrink-0 items-center justify-between px-6 py-6 text-[12px] text-ink-2 sm:px-10"
	>
		<span>{data.siteName}</span>
		<span class="flex items-center gap-3">
			<a href="/api-doc" class="inline-flex min-h-11 min-w-11 items-center justify-center hover:text-ink">API docs</a>
			<a href="/privacy" class="inline-flex min-h-11 min-w-11 items-center justify-center hover:text-ink">Privacy</a>
			<a href="/terms" class="inline-flex min-h-11 min-w-11 items-center justify-center hover:text-ink">Terms</a>
			<span>Private access</span>
		</span>
	</footer>
</div>
