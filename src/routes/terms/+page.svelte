<script>
	import Logo from '#lib/components/Logo.svelte';
	import ThemeToggle from '#lib/components/ThemeToggle.svelte';
	import { ArrowLeft } from 'lucide-svelte';

	let { data } = $props();
	const origin = $derived(data.origin);

	const sections = [
		{
			h: 'What this is',
			body: [
				'A drive that stores your files as documents in your own Telegram chat and serves them back to you. It is one deployment, run by one operator, for a small number of people — not a public hosting platform.'
			]
		},
		{
			h: 'Your account',
			body: [
				'You sign in with a Telegram account you control. You are responsible for that account and for anyone you let use it. If you lose access to it, you may lose access to what is stored in it.'
			]
		},
		{
			h: 'Your content stays yours',
			body: [
				'You keep every right you had in the files you upload. We claim no licence beyond storing, indexing by name, size and date, and serving them back to you.',
				'We do not read, scan or analyse your files to build profiles, train models, or target advertising. There is no advertising system.',
				'We are not a backup service. Keep your own copy of anything you cannot afford to lose. If your Telegram account is lost, restricted, or the chat is deleted, the files are gone and that is not recoverable from us.',
				'You are responsible for what you upload, store and share — including any obligation you have to other people whose material you upload.'
			]
		},
		{
			h: 'Moderation and reports',
			body: [
				'We do not monitor what you store. If a credible report or a legally binding order arrives, the operator can look at the specific content involved and act on it — remove it, restrict the account, or both.',
				'Any such look requires a written reason and is recorded in an audit log together with who did it and when. Access without a recorded reason is not permitted by the product.'
			]
		},
		{
			h: 'What gets an account suspended',
			body: [
				'Child sexual abuse material, non-consensual intimate imagery, malware and phishing kits, content that infringes someone else’s rights, content that is illegal where you or the operator are, and attempts to break, overload, or abuse the drive.',
				'Suspension signs the account out and blocks new sign-ins. It does not delete files, because the files live in your Telegram, not here.'
			]
		},
		{
			h: 'Availability and warranty',
			body: [
				'The drive is provided as it is. There is no service-level agreement, no uptime promise and no support commitment. It depends on Telegram, on hosting that can change or fail, and on the operator keeping it running.',
				'To the extent the law allows, no warranty is given — express or implied — including fitness for a particular purpose or freedom from errors.'
			]
		},
		{
			h: 'Limitation of liability',
			body: [
				'To the extent the law allows, the operator is not liable for lost or corrupted files, lost profits, business interruption, or any indirect or consequential loss arising from using this drive — including loss caused by downtime, by a mistake with the Telegram account, or by a change in Telegram’s service.',
				'Nothing here excludes liability that cannot lawfully be excluded.'
			]
		},
		{
			h: 'Leaving',
			body: [
				'You can stop using it at any time. Signing out ends the session; removing the account disconnects the drive from it. Your files stay in your Telegram and you can delete them there yourself.',
				'The operator can also stop offering the drive. If that happens you keep the documents, because they were never on our disk to begin with.'
			]
		},
		{
			h: 'Changes',
			body: ['This page is versioned with the product. The date below changes whenever the wording does.']
		}
	];
</script>

<svelte:head>
	<title>Terms · {data.siteName}</title>
	<meta name="description" content="Plain-language terms: what you own, what you are responsible for, and what this drive does not promise." />
	<meta name="robots" content="index, follow" />
	<link rel="canonical" href="{origin}/terms" />
	<meta property="og:type" content="article" />
	<meta property="og:title" content="Terms · {data.siteName}" />
	<meta property="og:url" content="{origin}/terms" />
</svelte:head>

<div class="min-h-[100dvh] bg-paper">
	<header class="mx-auto flex h-20 w-full max-w-[52rem] items-center justify-between px-6">
		<a href="/" class="flex items-center gap-2 text-[12.5px] font-medium text-ink-2 hover:text-ink">
			<ArrowLeft size={14} /> {data.siteName}
		</a>
		<ThemeToggle />
	</header>

	<main class="mx-auto w-full max-w-[52rem] px-6 pb-24">
		<h1 class="display text-[clamp(2rem,4.2vw,3rem)] leading-[1.02] tracking-[-0.03em] text-ink">Terms, in plain language</h1>
		<p class="mt-4 max-w-[38rem] text-[15px] leading-[1.7] text-ink-2">
			Short enough to read. The short version: the files are yours, the responsibility is yours, and the drive is offered as it is.
		</p>

		{#each sections as section}
			<section class="mt-9">
				<h2 class="text-[1.05rem] font-semibold text-ink">{section.h}</h2>
				{#each section.body as para}
					<p class="mt-2 text-[14px] leading-[1.75] text-ink-2">{para}</p>
				{/each}
			</section>
		{/each}

		<div class="mt-10 rounded-xl border border-warn/35 bg-warn/6 p-4">
			<p class="text-[12.5px] leading-[1.7] text-ink-2">
				<span class="font-medium text-ink">A note for the operator, not the visitor:</span> this is a plain-language summary written to match what
				the software actually does. It is not legal advice. Have a lawyer in your jurisdiction review it before you rely on it.
			</p>
		</div>

		<p class="mt-8 border-t border-rule pt-6 text-[12.5px] text-ink-2">
			Last updated <time datetime="2026-11-28">28 November 2026</time>.
		</p>
	</main>
</div>
