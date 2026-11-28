<script>
	import Logo from '#lib/components/Logo.svelte';
	import ThemeToggle from '#lib/components/ThemeToggle.svelte';
	import {
		ArrowRight,
		Folder,
		Infinity,
		Feather,
		ShieldCheck,
		Film,
		Image as ImageIcon,
		FileText,
		Music,
		Archive,
		Star
	} from 'lucide-svelte';

	let { data } = $props();

	const origin = $derived(data.origin);
	const title = 'TeleDrive — your files, in your Telegram';
	const description =
		'A private drive that stores your files in the Telegram account you already own. No plans, no meters, no ads, no analytics. Every claim on this page is one you can check.';

	const promises = [
		{
			icon: Folder,
			title: 'Yours to keep',
			body: 'Every upload becomes a Telegram document in your own chat. Stop using this drive and the files are still there, in Telegram, yours.'
		},
		{
			icon: Infinity,
			title: 'No plans, no meters',
			body: 'Nothing counts gigabytes, sells extra storage or throttles you at a tier. There is no pricing page because there is no bill.'
		},
		{
			icon: Feather,
			title: 'Quiet by design',
			body: 'No advertising, no tracking pixels, no third-party analytics, no feed. One person per deployment.'
		}
	];

	const tiles = [
		{ kind: 'Videos · 3', icon: Film, meta: '1280 × 720' },
		{ kind: 'Photos · 2', icon: ImageIcon, meta: '4032 × 3024' },
		{ kind: 'Files · 2', icon: FileText, meta: 'invoice-2026.pdf' },
		{ kind: 'Audio · 1', icon: Music, meta: 'voice-note.m4a' },
		{ kind: 'Archives · 1', icon: Archive, meta: 'backup.zip' },
		{ kind: 'Starred · 1', icon: Star, meta: 'tax-return.pdf' }
	];

	const faqs = [
		{
			q: 'Can the operator read my files?',
			a: 'Yes — and this page says so instead of pretending otherwise. The drive holds the session that reads your Telegram, so it is not end-to-end encrypted. What we do promise is checkable: nobody browses, and a moderation look needs a written reason that lands in an audit log you could be shown.'
		},
		{
			q: 'Is this anonymous?',
			a: 'No. You sign in with your Telegram account and we store that account, your number and an activity log. What we do not do is build a profile, sell data, or advertise to you. If anonymity is a hard requirement, this is not the right tool, and we would rather say that now.'
		},
		{
			q: 'Where do my files actually live?',
			a: 'In your Telegram: one document per part, in your storage chat. The server keeps a temporary cache while a download is served, plus a small database of names, sizes and stars. Delete the app and your files are untouched.'
		},
		{
			q: 'What if I upload something illegal?',
			a: 'You are responsible for what you store. We do not scan your files, but a credible report or a legal order will be acted on, and that action is logged. The terms say the same thing in more words.'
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
	<header class="mx-auto flex h-20 w-full max-w-[78rem] shrink-0 items-center justify-between px-6 sm:px-10">
		<a href="/" aria-label="{data.siteName} home"><Logo /></a>
		<div class="flex items-center gap-2">
			<ThemeToggle />
			<a href="/login" class="btn btn-ghost h-9">Sign in</a>
		</div>
	</header>

	<main class="mx-auto w-full max-w-[78rem] flex-1 px-6 sm:px-10">
		<section class="grid items-center gap-10 py-12 lg:grid-cols-[1.1fr_0.9fr] lg:py-16">
			<div class="max-w-[35rem]">
				<p class="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-accent">
					<span class="inline-block h-1.5 w-1.5 rounded-full bg-accent"></span> Private drive
				</p>
				<h1 class="display mt-3 text-[clamp(2.6rem,5.4vw,4.4rem)] leading-[0.97] tracking-[-0.035em] text-ink">
					Your files,<br />in your Telegram.
				</h1>
				<p class="mt-6 max-w-[30rem] text-[16.5px] leading-[1.65] text-ink-2">
					Sign in with the account you already own. Everything you upload becomes a Telegram document in your own chat — not a
					bucket someone else rents to you, and not another subscription.
				</p>

				<a
					href="/connect"
					class="cta group mt-8 flex h-14 w-full max-w-[21rem] items-center justify-between rounded-full pl-6 pr-2 text-[15px] font-medium transition-transform duration-150 active:scale-[0.99]"
				>
					<span>Continue with Telegram</span>
					<span class="cta-disc grid h-10 w-10 place-items-center rounded-full transition-transform duration-200 group-hover:translate-x-0.5">
						<ArrowRight size={17} strokeWidth={2} />
					</span>
				</a>

				<p class="mt-3 text-[12.5px] text-ink-2">
					Number, code, done — about thirty seconds. Nothing to install, nothing to pay.
					<a href="#look" class="ml-1 font-medium text-accent hover:underline">See it first</a>
				</p>

				<p class="mt-6 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12.5px] text-ink-2">
					<span>No plans</span>
					<span class="text-ink-3">·</span>
					<span>No meters</span>
					<span class="text-ink-3">·</span>
					<span>No analytics</span>
				</p>
			</div>

			<aside class="vault rounded-[20px] p-7" aria-label="What this drive actually stores">
				<p class="text-[11px] font-semibold uppercase tracking-[0.16em] vault-quiet">The honest ledger</p>
				<dl class="mt-5 space-y-3.5 text-[13px]">
					<div class="flex items-baseline justify-between gap-4 border-b pb-3 vault-rule">
						<dt class="vault-quiet">Your files</dt>
						<dd class="font-medium">In your Telegram</dd>
					</div>
					<div class="flex items-baseline justify-between gap-4 border-b pb-3 vault-rule">
						<dt class="vault-quiet">On our disk</dt>
						<dd class="font-medium">A cache, briefly</dd>
					</div>
					<div class="flex items-baseline justify-between gap-4 border-b pb-3 vault-rule">
						<dt class="vault-quiet">Ads &amp; trackers</dt>
						<dd class="font-medium">None</dd>
					</div>
					<div class="flex items-baseline justify-between gap-4 border-b pb-3 vault-rule">
						<dt class="vault-quiet">End-to-end encrypted</dt>
						<dd class="font-medium vault-accent">No — read why</dd>
					</div>
					<div class="flex items-baseline justify-between gap-4">
						<dt class="vault-quiet">Browsed by anyone</dt>
						<dd class="font-medium">Only with a logged reason</dd>
					</div>
				</dl>
				<a href="/privacy" class="mt-6 inline-flex items-center gap-1.5 text-[12.5px] font-medium vault-accent hover:underline">
					Read the full policy <ArrowRight size={13} />
				</a>
			</aside>
		</section>

		<section id="look" aria-labelledby="look-title" class="scroll-mt-8 border-t border-rule py-12">
			<div class="flex flex-wrap items-end justify-between gap-3">
				<div>
					<h2 id="look-title" class="display text-[1.6rem] leading-tight tracking-[-0.02em] text-ink">
						This is the actual gallery
					</h2>
					<p class="mt-1.5 text-[13px] text-ink-2">Not a mockup of a different product. Filter chips, order, page and favourites — the screens you get.</p>
				</div>
				<div class="flex flex-wrap gap-1" aria-hidden="true">
					<span class="rounded-full bg-accent px-3 py-1 text-[12px] font-medium text-[var(--on-thread)]">All</span>
					{#each ['Photos', 'Videos', 'Audio', 'Files', 'Archives'] as chip}
						<span class="rounded-full border border-rule-strong px-3 py-1 text-[12px] text-ink-2">{chip}</span>
					{/each}
				</div>
			</div>

			<div class="card mt-5 overflow-hidden">
				<div class="flex items-center justify-between border-b border-rule px-4 py-3">
					<div class="flex items-center gap-2">
						<span class="grid h-7 w-7 place-items-center rounded-full bg-accent/12 text-accent"><Folder size={14} /></span>
						<div>
							<p class="text-[12.5px] font-medium text-ink">TDriveMedia</p>
							<p class="num text-[11px] text-ink-3">9 items · newest first</p>
						</div>
					</div>
					<span class="hidden items-center gap-1 text-[11.5px] text-ink-3 sm:flex">Saved <Star size={12} /></span>
				</div>
				<div class="grid grid-cols-2 gap-2 p-3 sm:grid-cols-3 lg:grid-cols-6">
					{#each tiles as tile}
						<div class="rounded-xl border border-rule bg-paper-3/40 p-2.5">
							<div class="grid h-24 place-items-center rounded-lg bg-paper-2">
								<tile.icon size={20} strokeWidth={1.6} class="text-ink-3" />
							</div>
							<p class="mt-2 truncate text-[11.5px] font-medium text-ink">{tile.kind}</p>
							<p class="num mt-0.5 truncate text-[10.5px] text-ink-3">{tile.meta}</p>
						</div>
					{/each}
				</div>
			</div>
		</section>

		<section aria-labelledby="promises" class="border-t border-rule py-12">
			<h2 id="promises" class="text-[11px] font-semibold uppercase tracking-[0.18em] text-ink-3">Three things that are true</h2>
			<div class="mt-6 grid gap-4 sm:grid-cols-3">
				{#each promises as item}
					<article class="card p-5">
						<item.icon size={17} strokeWidth={1.8} class="text-accent" />
						<h3 class="mt-3 text-[15px] font-semibold text-ink">{item.title}</h3>
						<p class="mt-1.5 text-[13px] leading-[1.65] text-ink-2">{item.body}</p>
					</article>
				{/each}
			</div>
		</section>

		<section aria-labelledby="visibility" class="border-t border-rule py-12">
			<div class="flex flex-wrap items-end justify-between gap-3">
				<h2 id="visibility" class="display text-[1.6rem] leading-tight tracking-[-0.02em] text-ink">
					The page most drives don't publish
				</h2>
				<a href="/privacy" class="text-[12.5px] font-medium text-accent hover:underline">Full privacy page</a>
			</div>
			<p class="mt-2 max-w-[44rem] text-[13px] leading-[1.65] text-ink-2">
				Plenty of services tell you they cannot see your files. Some of them are guessing. Here is the same list with nothing
				removed.
			</p>

			<div class="mt-5 grid gap-4 lg:grid-cols-2">
				<div class="card p-5">
					<p class="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.14em] text-ink-3">
						<ShieldCheck size={14} class="text-moss" /> What is true
					</p>
					<ul class="mt-3 space-y-2 text-[13.5px] leading-[1.65] text-ink-2">
						<li>· Your files are Telegram documents in your own chat, not a hosted bucket.</li>
						<li>· Nobody browses your gallery by default; a review needs a written reason and enters the audit log.</li>
						<li>· No advertising, no tracking, no data selling, no third-party analytics.</li>
						<li>· Nothing meters your storage or charges you by the gigabyte.</li>
					</ul>
				</div>
				<div class="card p-5">
					<p class="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.14em] text-ink-3">
						<span class="text-warn">!</span> What is not true
					</p>
					<ul class="mt-3 space-y-2 text-[13.5px] leading-[1.65] text-ink-2">
						<li>· It is not end-to-end encrypted: the drive holds the session that reads your Telegram.</li>
						<li>· It is not anonymous: signing in stores your Telegram account and phone number.</li>
						<li>· The operator can technically read content — moderation is possible, and logged.</li>
						<li>· Deleting a file here does not erase the document from your Telegram.</li>
					</ul>
				</div>
			</div>
		</section>

		<section aria-labelledby="yours" class="border-t border-rule py-12">
			<h2 id="yours" class="display text-[1.6rem] leading-tight tracking-[-0.02em] text-ink">Your content is your responsibility</h2>
			<div class="mt-4 grid gap-4 lg:grid-cols-[1.2fr_1fr]">
				<div class="card p-5">
					<ul class="space-y-2.5 text-[13.5px] leading-[1.65] text-ink-2">
						<li>· <span class="font-medium text-ink">You own what you upload.</span> We do not claim a licence to it beyond storing and serving it back to you.</li>
						<li>· <span class="font-medium text-ink">We do not read or scan it</span> to build profiles, train models, or serve ads. There is no ad system to feed.</li>
						<li>· <span class="font-medium text-ink">We are not your backup.</span> Keep your own copy of anything that matters. Losing your Telegram account loses what is in it.</li>
						<li>· <span class="font-medium text-ink">You are liable for what you store and share.</span> Illegal content, someone else's private material, malware — that is yours, not ours.</li>
						<li>· <span class="font-medium text-ink">A credible report or a legal order will be acted on</span>, and the action is logged with a reason.</li>
					</ul>
				</div>
				<div class="vault flex flex-col justify-between rounded-[20px] p-6">
					<div>
						<p class="text-[11px] font-semibold uppercase tracking-[0.16em] vault-quiet">In one line</p>
						<p class="mt-3 text-[16px] leading-[1.5]">We keep the drive running. You own the files inside it.</p>
					</div>
					<a href="/terms" class="mt-5 inline-flex items-center gap-1.5 text-[12.5px] font-medium vault-accent hover:underline">
						Read the terms <ArrowRight size={13} />
					</a>
				</div>
			</div>
		</section>

		<section aria-labelledby="faq" class="border-t border-rule py-12">
			<h2 id="faq" class="display text-[1.6rem] leading-tight tracking-[-0.02em] text-ink">Questions people actually ask</h2>
			<div class="mt-5 divide-y divide-rule border-y border-rule">
				{#each faqs as faq}
					<details class="group py-4">
						<summary class="flex cursor-pointer list-none items-center justify-between gap-4 text-[14px] font-medium text-ink">
							{faq.q}
							<span class="text-ink-3 transition-transform group-open:rotate-45">+</span>
						</summary>
						<p class="mt-2.5 max-w-[46rem] text-[13.5px] leading-[1.7] text-ink-2">{faq.a}</p>
					</details>
				{/each}
			</div>

			<div class="mt-8 flex flex-wrap items-center gap-3">
				<a
					href="/connect"
					class="cta group flex h-12 items-center gap-3 rounded-full pl-5 pr-1.5 text-[14px] font-medium"
				>
					<span>Continue with Telegram</span>
					<span class="cta-disc grid h-9 w-9 place-items-center rounded-full"><ArrowRight size={15} strokeWidth={2} /></span>
				</a>
				<p class="text-[12.5px] text-ink-2">No plan to pick, no card, no trial.</p>
			</div>
		</section>
	</main>

	<footer class="border-t border-rule">
		<div class="mx-auto flex w-full max-w-[78rem] flex-wrap items-center justify-between gap-3 px-6 py-6 text-[12px] text-ink-3 sm:px-10">
			<p>{data.siteName} · a private deployment. One person, one account.</p>
			<nav class="flex items-center gap-4">
				<a href="/privacy" class="hover:text-ink">Privacy</a>
				<a href="/terms" class="hover:text-ink">Terms</a>
				<a href="/login" class="hover:text-ink">Sign in</a>
			</nav>
		</div>
	</footer>
</div>
