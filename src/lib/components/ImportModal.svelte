<script>
	import { drive, humanError } from '#lib/drive.svelte.js';
	import { toasts } from '#lib/toast.svelte.js';
	import { invalidateAll } from '$app/navigation';
	import { Link2, X, LoaderCircle, CheckCircle2 } from 'lucide-svelte';

	let link = $state('');
	let url = $state('');
	let chatId = $state('');
	let busy = $state(false);
	let error = $state('');
	let mode = $state('telegram');
	let destinations = $state([]);
	let importing = $state(false);
	let progress = $state(null);

	const open = $derived(drive.importOpen);

	$effect(() => {
		if (!open) return;
		error = '';
		fetch('/api/import')
			.then((r) => r.json())
			.then((data) => {
				destinations = data.destinations || [];
				if (!chatId && destinations.length) chatId = destinations[0].chatId;
			})
			.catch(() => {
				/* destinations are optional; the server falls back to the storage chat */
			});
	});

	async function submit() {
		if (mode === 'url') return submitUrl();
		if (!link.trim()) {
			error = 'Paste a Telegram post link first.';
			return;
		}
		busy = true;
		error = '';
		try {
			const res = await fetch('/api/import', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ link: link.trim(), chatId })
			});
			const data = await res.json();
			if (!res.ok) throw new Error(humanError(res.status, data.error));
			toasts.success(data.duplicate ? 'That post is already in your drive' : `${data.file.name} imported`);
			importing = true;
			await invalidateAll();
			setTimeout(() => {
				drive.importOpen = false;
				importing = false;
				link = '';
			}, 700);
		} catch (err) {
			error = err.message;
		} finally {
			busy = false;
		}
	}

	async function submitUrl() {
		if (!url.trim()) {
			error = 'Paste a file URL first.';
			return;
		}
		busy = true;
		error = '';
		progress = null;
		try {
			const res = await fetch('/api/import', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ url: url.trim() })
			});
			const data = await res.json();
			if (!res.ok) throw new Error(humanError(res.status, data.error));
			progress = data.job;
			while (progress && (progress.status === 'queued' || progress.status === 'running')) {
				await new Promise((resolve) => setTimeout(resolve, 900));
				const poll = await fetch(`/api/import/${progress.id}`);
				const body = await poll.json();
				if (!poll.ok) throw new Error(humanError(poll.status, body.error));
				progress = body.job;
			}
			if (!progress || progress.status === 'error') {
				throw new Error(progress?.error || 'Remote upload failed');
			}
			toasts.success(`${progress.name || bodyName(progress)} uploaded from URL`);
			importing = true;
			await invalidateAll();
			setTimeout(() => {
				drive.importOpen = false;
				importing = false;
				url = '';
				progress = null;
			}, 700);
		} catch (err) {
			error = err.message;
			progress = null;
		} finally {
			busy = false;
		}
	}

	function bodyName(job) {
		return job?.name || 'File';
	}

	function pick(next) {
		mode = next;
		error = '';
		importing = false;
	}
</script>

{#if open}
	<div
		class="fixed inset-0 z-[70] grid place-items-center bg-ink/30 p-4 backdrop-blur-[2px]"
		role="presentation"
		onclick={() => (drive.importOpen = false)}
	>
		<form
			class="rise w-full max-w-lg rounded-[14px] border border-rule bg-paper-2 p-6 shadow-xl"
			onclick={(e) => e.stopPropagation()}
			onsubmit={(e) => {
				e.preventDefault();
				submit();
			}}
			role="presentation"
		>
			<div class="flex items-start justify-between">
				<div>
					<h2 class="display text-[1.35rem] text-ink">
						{mode === 'url' ? 'Upload from a URL' : 'Add from Telegram'}
					</h2>
					<p class="mt-1 text-[12.5px] leading-relaxed text-ink-2">
						{mode === 'url'
							? 'TeleDrive fetches the file in the background and stores it in your drive.'
							: 'Paste a link to a post that has a file in it. The file is copied in place — nothing is re-uploaded.'}
					</p>
				</div>
				<button type="button" class="icon-btn h-7 w-7" onclick={() => (drive.importOpen = false)} aria-label="Close">
					<X size={14} />
				</button>
			</div>

			<div class="mt-4 inline-flex rounded-full border border-rule p-0.5" role="tablist" aria-label="Upload source">
				<button
					type="button"
					role="tab"
					aria-selected={mode === 'telegram'}
					class="rounded-full px-3 py-1 text-[11.5px] font-medium transition-colors {mode === 'telegram'
						? 'bg-ink text-paper'
						: 'text-ink-2 hover:text-ink'}"
					onclick={() => pick('telegram')}
				>
					Telegram link
				</button>
				<button
					type="button"
					role="tab"
					aria-selected={mode === 'url'}
					class="rounded-full px-3 py-1 text-[11.5px] font-medium transition-colors {mode === 'url'
						? 'bg-ink text-paper'
						: 'text-ink-2 hover:text-ink'}"
					onclick={() => pick('url')}
				>
					Remote URL
				</button>
			</div>

			{#if mode === 'telegram'}
				<label class="mt-5 block text-[12.5px] font-medium text-ink" for="import-link">Post link</label>
				<div class="relative mt-1.5">
					<Link2 size={13} class="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-2" />
					<input
						id="import-link"
						class="input pl-8"
						bind:value={link}
						placeholder="https://t.me/…"
						autocomplete="off"
						spellcheck="false"
					/>
				</div>
				<p class="mt-1.5 text-[11.5px] text-ink-2">
					Paste a link to any post you can open in Telegram.
				</p>

				{#if destinations.length > 1}
					<label class="mt-4 block text-[12.5px] font-medium text-ink" for="import-chat">Store it in</label>
					<select id="import-chat" class="input mt-1.5" bind:value={chatId}>
						{#each destinations as destination (destination.chatId)}
							<option value={destination.chatId}>{destination.title || destination.chatId}</option>
						{/each}
					</select>
				{/if}
			{:else}
				<label class="mt-5 block text-[12.5px] font-medium text-ink" for="import-url">File URL</label>
				<div class="relative mt-1.5">
					<Link2 size={13} class="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-2" />
					<input
						id="import-url"
						class="input pl-8"
						bind:value={url}
						placeholder="https://example.com/file.zip"
						autocomplete="off"
						spellcheck="false"
					/>
				</div>
				<p class="mt-1.5 text-[11.5px] text-ink-2">
					Public http(s) URLs only. Local and private network addresses are blocked.
				</p>
				{#if progress && (progress.status === 'queued' || progress.status === 'running')}
					<p class="mt-3 flex items-center gap-2 text-[12px] text-ink-2">
						<LoaderCircle size={13} class="animate-spin" />
						{#if progress.totalParts > 0}
							Fetching {progress.receivedParts || 0}/{progress.totalParts} parts…
						{:else}
							Fetching the file…
						{/if}
					</p>
				{/if}
			{/if}

			{#if error}
				<p class="mt-4 rounded-[10px] border-l-2 border-danger bg-danger/8 px-3 py-2 text-[12.5px] leading-relaxed text-danger">
					{error}
				</p>
			{/if}

			{#if importing}
				<p class="mt-4 flex items-center gap-2 text-[12.5px] text-success">
					<CheckCircle2 size={14} />
					{mode === 'url' ? 'Fetched into your drive.' : 'Copied into your drive.'}
				</p>
			{/if}

			<div class="mt-6 flex items-center justify-between gap-3">
				<p class="text-[11.5px] leading-relaxed text-ink-2">
					{mode === 'url'
						? 'The download runs on the server; you can close this dialog while it finishes.'
						: 'If a post cannot be read, ask an admin of that chat to allow access.'}
				</p>
				<div class="flex shrink-0 gap-2">
					<button type="button" class="btn btn-quiet" onclick={() => (drive.importOpen = false)}>Cancel</button>
					<button type="submit" class="btn btn-primary" disabled={busy}>
						{#if busy}<LoaderCircle size={13} class="animate-spin" />{:else}<Link2 size={13} />{/if}
						{mode === 'url' ? 'Fetch' : 'Import'}
					</button>
				</div>
			</div>
		</form>
	</div>
{/if}
