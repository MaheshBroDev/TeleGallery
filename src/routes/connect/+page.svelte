<script>
	import { ArrowLeft, LoaderCircle, MessagesSquare, Images, Star, ShieldCheck } from 'lucide-svelte';

	let { data } = $props();
	let step = $state('phone');
	let phone = $state('');
	let code = $state('');
	let password = $state('');
	let loginId = $state(null);
	let hint = $state(null);
	let error = $state(null);
	let busy = $state(false);

	const demo = $derived(data.provider === 'simulated');

	const steps = [
		{ key: 'phone', label: 'Number' },
		{ key: 'code', label: 'Code' },
		{ key: 'password', label: 'Password' }
	];

	const stepIndex = $derived(Math.max(0, steps.findIndex((item) => item.key === step)));

	async function send(url, body) {
		const res = await fetch(url, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(body)
		});
		const payload = await res.json().catch(() => ({}));
		if (!res.ok) throw new Error(payload.error || 'That did not work. Try again.');
		return payload;
	}

	async function submitPhone(event) {
		event.preventDefault();
		busy = true;
		error = null;
		try {
			const started = await send('/api/tg/login/start', { phone });
			loginId = started.loginId;
			step = started.step;
			hint = started.hint ?? null;
			code = '';
		} catch (err) {
			error = err.message;
		} finally {
			busy = false;
		}
	}

	async function submitCode(event) {
		event.preventDefault();
		busy = true;
		error = null;
		try {
			const result = await send('/api/tg/login/code', { loginId, code });
			if (result.step === 'ready') {
				location.href = result.redirect || '/chats';
				return;
			}
			step = result.step;
			hint = result.hint ?? null;
			password = '';
		} catch (err) {
			error = err.message;
		} finally {
			busy = false;
		}
	}

	async function submitPassword(event) {
		event.preventDefault();
		busy = true;
		error = null;
		try {
			const result = await send('/api/tg/login/password', { loginId, password });
			if (result.step === 'ready') {
				location.href = result.redirect || '/chats';
				return;
			}
			result.hint ? (hint = result.hint) : null;
		} catch (err) {
			error = err.message;
		} finally {
			busy = false;
		}
	}

	function restart() {
		step = 'phone';
		loginId = null;
		code = '';
		password = '';
		hint = null;
		error = null;
	}
</script>

<svelte:head>
	<title>Connect Telegram · {data.siteName}</title>
</svelte:head>

<div class="vault min-h-[100dvh]">
	<header class="mx-auto flex h-20 w-full max-w-[76rem] items-center justify-between px-5 sm:px-8">
		<a href="/" class="flex items-center gap-2 text-[13px] vault-quiet transition-colors hover:text-[var(--vault-ink)]">
			<ArrowLeft size={14} strokeWidth={2} />
			<span class="hidden sm:inline">Back</span>
		</a>
		<span class="display text-[1.05rem] tracking-[-0.02em]">{data.siteName}</span>
		<span class="w-16" aria-hidden="true"></span>
	</header>

	<main class="mx-auto grid w-full max-w-[76rem] gap-12 px-5 pb-16 sm:px-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-16 lg:pt-10">
		<section class="max-w-[27rem]">
			<p class="text-[11px] font-semibold uppercase tracking-[0.18em] vault-quiet">Your account</p>
			<h1 class="display mt-3 text-[clamp(2.3rem,4.4vw,3.1rem)] leading-[1.02]">
				{step === 'phone' ? 'Connect your Telegram' : step === 'code' ? 'Enter the code' : 'One more step'}
			</h1>
			<p class="mt-4 text-[14.5px] leading-[1.7] vault-quiet">
				{#if step === 'phone'}
					Sign in with the account that holds your files. Nothing is copied out of Telegram.
				{:else if step === 'code'}
					Telegram sent a code to your app. It expires in a few minutes.
				{:else}
					Your account asks for the password you set in Telegram.
				{/if}
			</p>

			<ol class="mt-8 flex items-center gap-2" aria-label="Progress">
				{#each steps as item, index}
					<li class="flex items-center gap-2">
						<span
							class="grid h-6 w-6 place-items-center rounded-full border text-[11px] font-semibold {index <= stepIndex
								? 'border-[var(--vault-accent)] text-[var(--vault-accent)]'
								: 'border-[var(--vault-line)] vault-quiet'}"
						>
							{index + 1}
						</span>
						<span class="text-[11.5px] {index <= stepIndex ? '' : 'vault-quiet'}">{item.label}</span>
						{#if index < steps.length - 1}
							<span class="ml-1 h-px w-6 bg-[var(--vault-line)]" aria-hidden="true"></span>
						{/if}
					</li>
				{/each}
			</ol>

			{#if error}
				<p role="alert" class="mt-6 border-l-2 border-[var(--wine)] bg-[var(--wine)]/12 px-3 py-2.5 text-[13px] leading-relaxed">
					{error}
				</p>
			{/if}

			{#if step === 'phone'}
				<form class="mt-6" onsubmit={submitPhone}>
					<label for="phone" class="text-[12px] font-medium">Phone number</label>
					<input
						id="phone"
						type="tel"
						inputmode="tel"
						autocomplete="tel"
						required
						bind:value={phone}
						placeholder="+1 415 555 0123"
						class="mt-2 w-full rounded-[10px] border border-[var(--vault-line)] bg-[var(--vault)]/60 px-3.5 py-3 text-[15px] outline-none placeholder:text-[var(--vault-quiet)] focus:border-[var(--vault-accent)]"
					/>
					<p class="mt-2 text-[11.5px] vault-quiet">Include the country code, starting with +.</p>
					<button class="btn btn-primary mt-5 w-full py-3" type="submit" disabled={busy}>
						{#if busy}<LoaderCircle size={14} class="animate-spin" /> Sending…{:else}Send code{/if}
					</button>
				</form>
			{:else if step === 'code'}
				<form class="mt-6" onsubmit={submitCode}>
					<label for="code" class="text-[12px] font-medium">Code from Telegram</label>
					<input
						id="code"
						type="text"
						inputmode="numeric"
						autocomplete="one-time-code"
						required
						bind:value={code}
						placeholder="12345"
						class="mt-2 w-full rounded-[10px] border border-[var(--vault-line)] bg-[var(--vault)]/60 px-3.5 py-3 text-[18px] tracking-[0.2em] outline-none placeholder:tracking-normal placeholder:text-[var(--vault-quiet)] focus:border-[var(--vault-accent)]"
					/>
					{#if hint}<p class="mt-2 text-[11.5px] vault-quiet">{hint}</p>{/if}
					<button class="btn btn-primary mt-5 w-full py-3" type="submit" disabled={busy}>
						{#if busy}<LoaderCircle size={14} class="animate-spin" /> Checking…{:else}Continue{/if}
					</button>
					<button class="mt-3 w-full text-[12px] vault-quiet underline-offset-4 hover:underline" type="button" onclick={restart}>
						Use another number
					</button>
				</form>
			{:else}
				<form class="mt-6" onsubmit={submitPassword}>
					<label for="password" class="text-[12px] font-medium">Two-step password</label>
					<input
						id="password"
						type="password"
						autocomplete="current-password"
						required
						bind:value={password}
						class="mt-2 w-full rounded-[10px] border border-[var(--vault-line)] bg-[var(--vault)]/60 px-3.5 py-3 text-[15px] outline-none focus:border-[var(--vault-accent)]"
					/>
					{#if hint}<p class="mt-2 text-[11.5px] vault-quiet">{hint}</p>{/if}
					<button class="btn btn-primary mt-5 w-full py-3" type="submit" disabled={busy}>
						{#if busy}<LoaderCircle size={14} class="animate-spin" /> Signing in…{:else}Sign in{/if}
					</button>
				</form>
			{/if}

			{#if demo}
				<p class="mt-8 border-t border-[var(--vault-line)] pt-4 text-[11.5px] leading-relaxed vault-quiet">
					This build runs with sample chats, so every screen can be tried without a phone.
				</p>
			{/if}
		</section>

		<aside class="hidden lg:block" aria-hidden="true">
			<div class="relative border-l border-dashed border-[var(--vault-line)] pl-6">
				{#each [{ icon: MessagesSquare, title: 'Your chats', body: 'Fetched when you ask, not before.' }, { icon: Images, title: 'A real gallery', body: 'Photos, clips, audio and files, in order.' }, { icon: Star, title: 'Kept favorites', body: 'Mark anything important and find it again.' }, { icon: ShieldCheck, title: 'Yours alone', body: 'Your sign-in stays on this server.' }] as row}
					<div class="relative py-4">
						<span class="absolute -left-[31px] top-[22px] grid h-3.5 w-3.5 place-items-center rounded-full bg-[var(--vault)]">
							<span class="h-1.5 w-1.5 rounded-full bg-[var(--vault-accent)]"></span>
						</span>
						<row.icon size={15} strokeWidth={1.6} class="vault-quiet" />
						<p class="mt-2 text-[13.5px]">{row.title}</p>
						<p class="mt-0.5 text-[12px] leading-relaxed vault-quiet">{row.body}</p>
					</div>
				{/each}
			</div>
		</aside>
	</main>
</div>
