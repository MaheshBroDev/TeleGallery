<script>
	import Logo from '#lib/components/Logo.svelte';
	import ThemeToggle from '#lib/components/ThemeToggle.svelte';
	import { ArrowRight, Folder, Infinity, Feather, ShieldCheck } from 'lucide-svelte';

	let { data } = $props();

	const origin = $derived(data.origin);
	const title = 'TeleDrive — your files, in your Telegram';
	const description =
		'A private drive that stores your files in the Telegram account you already own. No plans, no meters, no ads, no analytics. Plain language about what the operator can and cannot see.';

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

	const faqs = [
		{
			q: 'Can the operator read my files?',
			a: 'Yes — and this page says so instead of pretending otherwise. The drive holds the session that reads your Telegram, so it is not end-to-end encrypted. What we promise is different and checkable: no browsing, no profiling, and every moderation look requires a written reason that lands in an audit log.'
		},
		{
			q: 'Is this anonymous?',
			a: 'No. You sign in with your Telegram account and the drive stores that account, your number and an activity log. What it does not do is build a profile, sell data or advertise to you.'
		},
		{
			q: 'Where do my files actually live?',
			a: 'In your Telegram: one document per part, in your storage chat. The server keeps a temporary cache while a download is served and its own small database for names, sizes and stars.'
		},
		{
			q: 'What happens if I stop using it?',
			a: 'Signing out ends the session. The files stay in your Telegram, and you can delete them there whenever you like — they do not depend on this drive existing.'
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
		<section class="grid items-center gap-10 py-12 lg:grid-cols-[1.15fr_0.85fr] lg:py-20">
			<div class="max-w-[36rem]">
				<p class="text-[11px] font-semibold uppercase tracking-[0.18em] text-accent">Private drive</p>
				<h1 class="display mt-3 text-[clamp(2.6rem,5.6vw,4.6rem)] leading-[0.97] tracking-[-0.035em] text-ink">
					Your files,<br />in your Telegram.
				</h1>
				<p class="mt-6 max-w-[30rem] text-[16.5px] leading-[1.65] text-ink-2">
					Sign in with the account you already own. Everything you upload becomes a Telegram document in your own chat — not a
					bucket someone else rents to you.
				</p>

				<a
					href="/connect"
					class="cta group mt-9 flex h-14 w-full max-w-[21rem] items-center justify-between rounded-full pl-6 pr-2 text-[15px] font-medium transition-transform duration-150 active:scale-[0.99]"
				>
					<span>Continue with Telegram</span>
					<span class="cta-disc grid h-10 w-10 place-items-center rounded-full transition-transform duration-200 group-hover:translate-x-0.5">
						<ArrowRight size={17} strokeWidth={2} />
					</span>
				</a>

				<p class="mt-5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12.5px] text-ink-2">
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
						<dt class="vault-quiet">Moderation looks</dt>
						<dd class="font-medium">Reason + audit log</dd>
					</div>
				</dl>
				<a href="/privacy" class="mt-6 inline-flex items-center gap-1.5 text-[12.5px] font-medium vault-accent hover:underline">
					Read the full policy <ArrowRight size={13} />
				</a>
			</aside>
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
					What we can see — and what we refuse to claim
				</h2>
				<a href="/privacy" class="text-[12.5px] font-medium text-accent hover:underline">Full privacy page</a>
			</div>

			<div class="mt-5 grid gap-4 lg:grid-cols-2">
				<div class="card p-5">
					<p class="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.14em] text-ink-3">
						<ShieldCheck size={14} class="text-moss" /> What is true
					</p>
					<ul class="mt-3 space-y-2 text-[13.5px] leading-[1.65] text-ink-2">
						<li>· Your files are Telegram documents in your own chat, not a hosted bucket.</li>
						<li>· An admin opening anyone's gallery needs a written reason, and that reason is logged with their name.</li>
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
						<li>· It is not anonymous: signing in means storing your Telegram account and phone number.</li>
						<li>· The operator can technically read content — moderation is possible, and logged.</li>
						<li>· Deleting a file here does not erase the document from your Telegram.</li>
					</ul>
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
		</section>
	</main>

	<footer class="border-t border-rule">
		<div class="mx-auto flex w-full max-w-[78rem] flex-wrap items-center justify-between gap-3 px-6 py-6 text-[12px] text-ink-3 sm:px-10">
			<p>{data.siteName} · a private deployment. One person, one account.</p>
			<nav class="flex items-center gap-4">
				<a href="/privacy" class="hover:text-ink">Privacy</a>
				<a href="/login" class="hover:text-ink">Sign in</a>
			</nav>
		</div>
	</footer>
</div>
