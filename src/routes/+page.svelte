<script>
	import Logo from '#lib/components/Logo.svelte';
	import ThemeToggle from '#lib/components/ThemeToggle.svelte';
	import { ArrowRight, Lock, Folder, Film, Image as ImageIcon, FileText, Music, Archive, Star } from 'lucide-svelte';

	let { data } = $props();

	const origin = $derived(data.origin);
	const title = 'TeleDrive — your files, in your Telegram';
	const description =
		'A private drive that stores your files in the Telegram account you already have. No plans, no meters, no ads. The page says exactly what the operator can and cannot see.';

	const seam = [
		{ name: 'Contracts', meta: '2.4 MB', icon: FileText },
		{ name: 'Photos', meta: '184 files', icon: ImageIcon },
		{ name: 'Receipts', meta: '12 files', icon: FileText }
	];

	const truths = [
		{
			lead: 'Yours to keep',
			body: 'Every upload becomes a Telegram document in your own chat. Stop using this drive and the files are still there, in Telegram, yours.'
		},
		{
			lead: 'No plans, no meters',
			body: 'Nothing counts gigabytes, sells extra storage or throttles you at a tier. There is no pricing page because there is no bill.'
		},
		{
			lead: 'Quiet by design',
			body: 'No advertising, no tracking pixels, no third party analytics, no feed. One person per deployment.'
		}
	];

	const tiles = [
		{ label: 'Videos · 3', meta: '1280 × 720', icon: Film },
		{ label: 'Photos · 2', meta: '4032 × 3024', icon: ImageIcon },
		{ label: 'Files · 2', meta: 'invoice-2026.pdf', icon: FileText },
		{ label: 'Audio · 1', meta: 'voice-note.m4a', icon: Music },
		{ label: 'Archives · 1', meta: 'backup.zip', icon: Archive },
		{ label: 'Starred · 1', meta: 'tax-return.pdf', icon: Star }
	];

	const canSee = [
		'Your files are Telegram documents in your own chat, not a hosted bucket.',
		'Nobody browses your gallery by default. A review needs a written reason and enters the audit log.',
		'No advertising, no tracking, no data selling, no third party analytics.',
		'Nothing meters your storage or charges you by the gigabyte.'
	];

	const cannotSee = [
		'It is not end to end encrypted. The drive holds the session that reads your Telegram.',
		'It is not anonymous. Signing in stores your Telegram account and phone number.',
		'The operator can technically read content. Moderation is possible, and logged.',
		'Moving a file to trash here does not erase its Telegram document; deleting it forever does.'
	];

	const faqs = [
		{
			q: 'Can the operator read my files?',
			a: 'Yes, and this page says so instead of pretending otherwise. The drive holds the session that reads your Telegram, so it is not end to end encrypted. What is promised is narrower and checkable: nobody browses, and a moderation look needs a written reason that lands in an audit log.'
		},
		{
			q: 'Is this anonymous?',
			a: 'No. You sign in with your Telegram account and we store that account, your number and an activity log. What we do not do is build a profile, sell data, or advertise to you. If anonymity is a hard requirement, this is not the right tool.'
		},
		{
			q: 'Where do my files actually live?',
			a: 'In your Telegram: one document per part, in your storage chat. The server keeps a temporary cache while a download is served, plus a small database of names, sizes and stars. Delete the app and your files are untouched.'
		},
		{
			q: 'What if I upload something illegal?',
			a: 'You are responsible for what you store. We do not scan your files, but a credible report or a legal order will be acted on, and that action is logged with a reason.'
		}
	];

	const jsonLd = $derived({
		'@context': 'https://schema.org',
		'@type': 'WebApplication',
		name: 'TeleDrive',
		url: origin,
		applicationCategory: 'StorageApplication',
		operatingSystem: 'Web',
		description,
		offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' }
	});
</script>

<svelte:head>
	<title>{title}</title>
	<meta name="description" content={description} />
	<meta name="robots" content="index, follow" />
	<link rel="canonical" href="{origin}/" />
	<meta property="og:type" content="website" />
	<meta property="og:site_name" content={data.siteName} />
	<meta property="og:title" content={title} />
	<meta property="og:description" content={description} />
	<meta property="og:url" content="{origin}/" />
	<meta name="twitter:card" content="summary" />
	<meta name="twitter:title" content={title} />
	<meta name="twitter:description" content={description} />
	<script type="application/ld+json">{JSON.stringify(jsonLd)}</script>
</svelte:head>

<div class="flex min-h-[100dvh] flex-col bg-paper">
	<header class="mx-auto flex h-[4.5rem] w-full max-w-[76rem] shrink-0 items-center justify-between px-6 sm:px-8">
		<a href="/" aria-label="{data.siteName} home"><Logo /></a>
		<div class="flex items-center gap-3">
			<ThemeToggle />
			<a href="/api-doc" class="text-[12.5px] font-medium text-ink-2 underline-offset-4 transition-colors hover:text-ink hover:underline">API docs</a>
					<a href="/login" class="text-[12.5px] font-medium text-ink-2 underline-offset-4 transition-colors hover:text-ink hover:underline">Sign in</a>
		</div>
	</header>

	<main class="mx-auto w-full max-w-[76rem] flex-1 px-6 sm:px-8">
		<section class="grid items-center gap-12 pb-14 pt-8 sm:pb-20 sm:pt-12 lg:grid-cols-12 lg:gap-8">
			<div class="lg:col-span-7">
				<h1 class="display text-[clamp(2.9rem,5.4vw,5rem)] leading-[0.94] tracking-[-0.038em] text-ink">
					Your files,<br />in your Telegram.
				</h1>
				<p class="mt-7 max-w-[31rem] text-[16.5px] leading-[1.6] text-ink-2">
					Sign in with the account you already have. Everything you upload is stored in your own chat there, not in a
					bucket someone rents to you.
				</p>

				<a
					href="/connect"
					class="cta group mt-8 flex h-[3.5rem] w-full max-w-[20rem] items-center justify-between rounded-full pl-6 pr-1.5 text-[15px] font-medium transition-transform duration-150 active:scale-[0.99]"
				>
					<span>Continue with Telegram</span>
					<span class="cta-disc grid h-11 w-11 place-items-center rounded-full transition-transform duration-200 group-hover:translate-x-1">
						<ArrowRight size={17} strokeWidth={2} />
					</span>
				</a>

				<p class="mt-4 flex items-center gap-2 text-[12.5px] text-ink-2">
					<Lock size={13} strokeWidth={1.8} class="text-accent" />
					About thirty seconds. No password to remember, no plan to pick.
				</p>
			</div>

			<div class="lg:col-span-5" aria-hidden="true">
				<div class="seam">
					{#each seam as node, i}
						<div class="seam-node" style="--i:{i}">
							<span class="seam-dot"></span>
							<node.icon size={15} strokeWidth={1.7} class="text-ink-2" />
							<span class="text-[13.5px] text-ink">{node.name}</span>
							<span class="num ml-auto text-[11.5px] text-ink-2">{node.meta}</span>
						</div>
					{/each}
					<div class="seam-node seam-end" style="--i:3">
						<span class="seam-dot seam-dot-live"></span>
						<Lock size={14} strokeWidth={1.9} class="text-accent" />
						<span class="text-[13.5px] font-medium text-ink">Your Telegram</span>
					</div>
				</div>
			</div>
		</section>

		<section aria-labelledby="room" class="border-t border-rule py-14 sm:py-18">
			<div class="max-w-[38rem]">
				<h2 id="room" class="display text-[1.6rem] leading-tight tracking-[-0.02em] text-ink">The room behind the door</h2>
				<p class="mt-2 text-[13.5px] leading-[1.6] text-ink-2">
					This is the gallery, not a picture of a different product. Filter by type, flip the order, star what matters.
				</p>
			</div>

			<div class="mt-6 border border-rule bg-[var(--shell)]">
				<div class="flex flex-wrap items-center justify-between gap-2 border-b border-rule px-4 py-3">
					<div class="flex items-center gap-2.5">
						<span class="grid h-7 w-7 place-items-center rounded-full bg-accent/12 text-accent"><Folder size={14} /></span>
						<span class="text-[12.5px] font-medium text-ink">TDriveMedia</span>
						<span class="num text-[11px] text-ink-2">9 items, newest first</span>
					</div>
					<div class="flex items-center gap-3 text-[11.5px] text-ink-2">
						<span class="flex items-center gap-1"><Star size={12} /> Saved</span>
						<span>Load more</span>
					</div>
				</div>
				<div class="grid grid-cols-2 gap-px bg-rule sm:grid-cols-3 lg:grid-cols-6">
					{#each tiles as tile}
						<div class="bg-[var(--shell)] p-3">
							<div class="grid h-20 place-items-center rounded-[10px] bg-paper-3/50">
								<tile.icon size={19} strokeWidth={1.6} class="text-ink-2" />
							</div>
							<p class="mt-2.5 truncate text-[11.5px] font-medium text-ink">{tile.label}</p>
							<p class="num mt-0.5 truncate text-[10.5px] text-ink-2">{tile.meta}</p>
						</div>
					{/each}
				</div>
			</div>
		</section>

		<section aria-labelledby="true" class="border-t border-rule py-14 sm:py-18">
			<h2 id="true" class="display text-[1.6rem] leading-tight tracking-[-0.02em] text-ink">What stays true</h2>
			<dl class="mt-6 grid gap-x-10 gap-y-6 sm:grid-cols-3">
				{#each truths as item}
					<div class="border-t border-rule pt-4">
						<dt class="text-[14px] font-semibold text-ink">{item.lead}</dt>
						<dd class="mt-1.5 text-[13.5px] leading-[1.6] text-ink-2">{item.body}</dd>
					</div>
				{/each}
			</dl>
		</section>

		<section aria-labelledby="see" class="border-t border-rule py-14 sm:py-18">
			<div class="flex flex-wrap items-baseline justify-between gap-3">
				<h2 id="see" class="display max-w-[30rem] text-[1.6rem] leading-tight tracking-[-0.02em] text-ink">
					The page most drives do not publish
				</h2>
				<a href="/privacy" class="text-[12.5px] font-medium text-accent-ink underline-offset-4 hover:underline">Read the full policy</a>
			</div>
			<p class="mt-2 max-w-[42rem] text-[13.5px] leading-[1.6] text-ink-2">
				Plenty of services say they cannot see your files. Some of them are guessing. Here is the same list with nothing removed.
			</p>

			<div class="mt-7 grid gap-8 lg:grid-cols-2 lg:gap-12">
				<div>
					<h3 class="border-b border-rule pb-2 text-[11.5px] font-semibold uppercase tracking-[0.14em] text-ink-2">True</h3>
					<ul class="mt-3 space-y-2.5 text-[13.5px] leading-[1.65] text-ink-2">
						{#each canSee as line}<li>{line}</li>{/each}
					</ul>
				</div>
				<div>
					<h3 class="border-b border-rule pb-2 text-[11.5px] font-semibold uppercase tracking-[0.14em] text-ink-2">Not true</h3>
					<ul class="mt-3 space-y-2.5 text-[13.5px] leading-[1.65] text-ink-2">
						{#each cannotSee as line}<li>{line}</li>{/each}
					</ul>
				</div>
			</div>
		</section>

		<section aria-labelledby="yours" class="border-t border-rule py-14 sm:py-18">
			<h2 id="yours" class="display text-[1.6rem] leading-tight tracking-[-0.02em] text-ink">Your content is your responsibility</h2>
			<div class="mt-6 grid gap-8 lg:grid-cols-[1.25fr_1fr] lg:gap-12">
				<dl class="space-y-4">
					<div class="flex flex-col gap-0.5 border-b border-rule pb-4 sm:flex-row sm:gap-6">
						<dt class="w-[11.5rem] shrink-0 text-[13px] font-semibold text-ink">You own it</dt>
						<dd class="text-[13.5px] leading-[1.6] text-ink-2">No licence is claimed beyond storing it and serving it back to you.</dd>
					</div>
					<div class="flex flex-col gap-0.5 border-b border-rule pb-4 sm:flex-row sm:gap-6">
						<dt class="w-[11.5rem] shrink-0 text-[13px] font-semibold text-ink">Not scanned</dt>
						<dd class="text-[13.5px] leading-[1.6] text-ink-2">No profiles, no model training, no ad targeting. There is no ad system to feed.</dd>
					</div>
					<div class="flex flex-col gap-0.5 border-b border-rule pb-4 sm:flex-row sm:gap-6">
						<dt class="w-[11.5rem] shrink-0 text-[13px] font-semibold text-ink">Not a backup</dt>
						<dd class="text-[13.5px] leading-[1.6] text-ink-2">Keep your own copy of anything that matters. Losing the Telegram account loses what is in it.</dd>
					</div>
					<div class="flex flex-col gap-0.5 sm:flex-row sm:gap-6">
						<dt class="w-[11.5rem] shrink-0 text-[13px] font-semibold text-ink">Yours to answer for</dt>
						<dd class="text-[13.5px] leading-[1.6] text-ink-2">
							Illegal content, someone else's private material, malware: that is on you. A credible report or a legal order gets acted on,
							and logged.
						</dd>
					</div>
				</dl>

				<div class="vault flex flex-col justify-between rounded-[18px] p-6">
					<p class="text-[17px] leading-[1.45]">We keep the drive running.<br />You own the files inside it.</p>
					<a href="/terms" class="mt-6 inline-flex items-center gap-1.5 text-[12.5px] font-medium vault-accent underline-offset-4 hover:underline">
						Read the terms <ArrowRight size={13} />
					</a>
				</div>
			</div>
		</section>

		<section aria-labelledby="faq" class="border-t border-rule py-14 sm:py-18">
			<h2 id="faq" class="display text-[1.6rem] leading-tight tracking-[-0.02em] text-ink">Questions people actually ask</h2>
			<div class="mt-6 border-t border-rule">
				{#each faqs as faq}
					<details class="group border-b border-rule">
						<summary class="flex cursor-pointer list-none items-baseline justify-between gap-6 py-4 text-[14.5px] font-medium text-ink">
							{faq.q}
							<span class="text-ink-2 transition-transform duration-200 group-open:rotate-45">+</span>
						</summary>
						<p class="max-w-[44rem] pb-5 text-[13.5px] leading-[1.7] text-ink-2">{faq.a}</p>
					</details>
				{/each}
			</div>

			<div class="mt-10 flex flex-wrap items-center gap-x-5 gap-y-3">
				<a href="/connect" class="cta group flex h-12 items-center gap-3 rounded-full pl-5 pr-1.5 text-[14px] font-medium">
					<span>Continue with Telegram</span>
					<span class="cta-disc grid h-9 w-9 place-items-center rounded-full"><ArrowRight size={15} strokeWidth={2} /></span>
				</a>
				<p class="text-[12.5px] text-ink-2">No plan to pick, no card, no trial.</p>
			</div>
		</section>
	</main>

	<footer class="border-t border-rule">
		<div class="mx-auto flex w-full max-w-[76rem] flex-wrap items-center justify-between gap-3 px-6 py-6 text-[12px] text-ink-2 sm:px-8">
			<p>{data.siteName}. One person per deployment.</p>
			<nav class="flex items-center gap-5">
				<a href="/api-doc" class="inline-flex min-h-11 items-center underline-offset-4 hover:text-ink hover:underline">API docs</a>
				<a href="/privacy" class="inline-flex min-h-11 items-center underline-offset-4 hover:text-ink hover:underline">Privacy</a>
				<a href="/terms" class="inline-flex min-h-11 items-center underline-offset-4 hover:text-ink hover:underline">Terms</a>
				<a href="/login" class="inline-flex min-h-11 items-center underline-offset-4 hover:text-ink hover:underline">Sign in</a>
			</nav>
		</div>
	</footer>
</div>

<style>
	.seam {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: 1.35rem;
		padding: 1.5rem 0 1.5rem 1.75rem;
		border-left: 1px dashed var(--line-strong);
		margin-left: 0.35rem;
	}
	.seam-node {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		opacity: 0;
		transform: translateY(6px);
		animation: seam-in 520ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
		animation-delay: calc(120ms + var(--i) * 90ms);
	}
	.seam-dot {
		position: absolute;
		left: -0.32rem;
		height: 0.5rem;
		width: 0.5rem;
		border-radius: 999px;
		background: var(--line-strong);
	}
	.seam-dot-live {
		background: var(--thread);
		box-shadow: 0 0 0 4px color-mix(in oklab, var(--thread) 12%, transparent);
	}
	.seam-end {
		margin-top: 0.5rem;
	}
	@keyframes seam-in {
		to {
			opacity: 1;
			transform: translateY(0);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.seam-node {
			animation: none;
			opacity: 1;
			transform: none;
		}
	}
</style>
