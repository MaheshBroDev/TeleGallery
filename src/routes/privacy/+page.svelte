<script>
	import Logo from '#lib/components/Logo.svelte';
	import ThemeToggle from '#lib/components/ThemeToggle.svelte';
	import { ArrowLeft } from 'lucide-svelte';

	let { data } = $props();
	const origin = $derived(data.origin);
</script>

<svelte:head>
	<title>Privacy · {data.siteName}</title>
	<meta
		name="description"
		content="Plain language about what this drive stores, what the operator can see, and what it refuses to do."
	/>
	<meta name="robots" content="index, follow" />
	<link rel="canonical" href="{origin}/privacy" />
	<meta property="og:type" content="article" />
	<meta property="og:title" content="Privacy · {data.siteName}" />
	<meta property="og:description" content="What this drive stores, what its operator can see, and what it will not do." />
	<meta property="og:url" content="{origin}/privacy" />
</svelte:head>

<div class="min-h-[100dvh] bg-paper">
	<header class="mx-auto flex h-20 w-full max-w-[52rem] items-center justify-between px-6">
		<a href="/" class="flex items-center gap-2 text-[12.5px] font-medium text-ink-2 hover:text-ink">
			<ArrowLeft size={14} /> {data.siteName}
		</a>
		<ThemeToggle />
	</header>

	<main class="mx-auto w-full max-w-[52rem] px-6 pb-24">
		<h1 class="display text-[clamp(2rem,4.2vw,3rem)] leading-[1.02] tracking-[-0.03em] text-ink">What we store, and what we can see</h1>
		<p class="mt-4 max-w-[36rem] text-[15px] leading-[1.7] text-ink-2">
			This page exists so nobody has to guess. It describes the deployment you are using, in the same words we would use to a
			colleague — including the parts that are not flattering.
		</p>

		<section class="mt-10">
			<h2 class="text-[1.1rem] font-semibold text-ink">It is not end-to-end encrypted</h2>
			<p class="mt-2 text-[14px] leading-[1.75] text-ink-2">
				Your files are ordinary Telegram documents in a chat the bot can reach. Telegram encrypts them in transit and at rest, and
				this app stores nothing on its own disk but a temporary cache while a download is in flight. But the app holds a session
				that can read those documents, which means <span class="font-medium text-ink">the person running this server can read them
				too</span>. If you need a guarantee even the operator cannot break, encrypt the file before you upload it.
			</p>
		</section>

		<section class="mt-8">
			<h2 class="text-[1.1rem] font-semibold text-ink">What is kept on the server</h2>
			<ul class="mt-2 space-y-1.5 text-[14px] leading-[1.7] text-ink-2">
				<li>· Your Telegram id, display name, username and phone number.</li>
				<li>· Your Telegram session string, sealed with AES-256-GCM under the server's secret.</li>
				<li>· A list of your chats and the details of each file: name, size, type, date, and whether you starred it.</li>
				<li>· An activity log of actions (sign-in, upload, download, delete, share) with timestamps and IP addresses.</li>
				<li>· File parts, briefly, in a cache under <span class="font-mono text-[12.5px]">/data</span> while a download is served.</li>
			</ul>
		</section>

		<section class="mt-8">
			<h2 class="text-[1.1rem] font-semibold text-ink">Moderation is possible, and it is logged</h2>
			<p class="mt-2 text-[14px] leading-[1.75] text-ink-2">
				An operator can open a gallery of a person's files for moderation. That is the honest trade of running a service where
				content can be reported. Every time a gallery or a file is opened this way, a written reason is required and an audit entry is
				written with the operator's account, the person affected, the timestamp and the reason. There is no silent viewing.
			</p>
		</section>

		<section class="mt-8">
			<h2 class="text-[1.1rem] font-semibold text-ink">What this service does not do</h2>
			<ul class="mt-2 space-y-1.5 text-[14px] leading-[1.7] text-ink-2">
				<li>· No advertising, no tracking pixels, no third-party analytics.</li>
				<li>· No selling or sharing of your data with anyone.</li>
				<li>· No public profile and no feed; one person, one account.</li>
				<li>· No per-gigabyte billing, and no meter watching your storage.</li>
			</ul>
		</section>

		<section class="mt-8">
			<h2 class="text-[1.1rem] font-semibold text-ink">Leaving</h2>
			<p class="mt-2 text-[14px] leading-[1.75] text-ink-2">
				Signing out ends this browser's session. Removing the Telegram account disconnects this app from it. Deleting a file removes
				the drive's copy of the record — the documents themselves remain in your Telegram chat, because that is where they live, and
				you can delete them there at any time.
			</p>
		</section>

		<p class="mt-12 border-t border-rule pt-6 text-[12.5px] text-ink-2">
			Last updated <time datetime="2026-11-28">28 November 2026</time>.
		</p>
	</main>
</div>
