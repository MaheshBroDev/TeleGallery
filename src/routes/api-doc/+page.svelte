<script>
	import Logo from '#lib/components/Logo.svelte';
	import ThemeToggle from '#lib/components/ThemeToggle.svelte';
	import { Copy, Check, ArrowLeft, KeyRound, Terminal, Cloud, UploadCloud, Link2, FolderTree, TriangleAlert } from 'lucide-svelte';

	let { data } = $props();
	const origin = $derived(data.origin || (typeof location !== 'undefined' ? location.origin : ''));
	const api = $derived(`${origin}/api/v1`);
	const dav = $derived(`${origin}/dav/`);
	const isSignedIn = $derived(Boolean(data.user));

	let copied = $state('');

	async function copy(text, id) {
		try {
			await navigator.clipboard.writeText(text);
			copied = id;
			setTimeout(() => {
				if (copied === id) copied = '';
			}, 1600);
		} catch {
			/* clipboard unavailable */
		}
	}

	const toc = [
		{ id: 'auth', label: 'Authentication' },
		{ id: 'quick-start', label: 'Quick start' },
		{ id: 'files', label: 'Files' },
		{ id: 'uploads', label: 'Resumable uploads' },
		{ id: 'imports', label: 'Remote & Telegram imports' },
		{ id: 'webdav', label: 'WebDAV & rclone' },
		{ id: 'cli', label: 'CLI' },
		{ id: 'errors', label: 'Errors & limits' }
	];

	const fileEndpoints = [
		{ method: 'GET', path: '/me', desc: 'Current user, usage and root folder.' },
		{ method: 'GET', path: '/files', desc: 'List a folder. Query: parent, q, starred=1, recent=1, trash=1, limit.' },
		{ method: 'POST', path: '/files', desc: 'Upload multipart <= 32 MB (field: file) or create a folder with JSON { kind: "folder", name, parentId }.' },
		{ method: 'GET', path: '/files/{id}', desc: 'Fetch one file or folder.' },
		{ method: 'PATCH', path: '/files/{id}', desc: 'Rename, star or move: { name?, starred?, parentId? }.' },
		{ method: 'DELETE', path: '/files/{id}', desc: 'Move to trash, or permanently purge with ?purge=1.' },
		{ method: 'GET', path: '/files/{id}/content', desc: 'Download bytes; supports Range requests. HEAD also works.' }
	];

	const uploadFields = [
		['uploadId', 'string', 'Use this id for status, parts, complete and abort.'],
		['name', 'string', 'Stored file name.'],
		['size', 'number', 'Total bytes declared at init.'],
		['parentId', 'string | null', 'Destination folder.'],
		['partSize', 'number', 'Chunk size in bytes (default 8 MiB).'],
		['parts', 'number', 'Total number of parts.'],
		['received', 'number[]', 'Indexes of parts already stored.'],
		['fingerprint', 'string | null', 'SHA-256 of the first 1 MiB, echoed back for resume matching.'],
		['put', 'string', 'Part URL template: /api/v1/uploads/{id}/parts/{index}.'],
		['complete', 'string', 'Complete URL: /api/v1/uploads/{id}/complete.'],
		['status', 'string', 'Status URL: /api/v1/uploads/{id}.'],
		['abort', 'string', 'Delete/abort URL: /api/v1/uploads/{id}.']
	];

	const jobFields = [
		['id', 'string', 'Job id.'],
		['kind', '"url" | "telegram"', 'Source type.'],
		['status', '"queued" | "running" | "done" | "error"', 'Current state.'],
		['fileId', 'string | null', 'Created file id when done.'],
		['duplicate', 'boolean', 'True when a Telegram source link was already imported.'],
		['error', 'string | null', 'Human-readable failure reason.'],
		['size', 'number', 'Known byte size.'],
		['receivedParts / totalParts', 'number', 'Transfer progress for URL jobs.'],
		['createdAt / updatedAt', 'string', 'ISO timestamps.']
	];

	const quickStart = $derived(`export TELEDRIVE_TOKEN="tgd_your_token"

curl -H "Authorization: Bearer $TELEDRIVE_TOKEN" \\
  ${api}/me

curl -H "Authorization: Bearer $TELEDRIVE_TOKEN" \\
  "${api}/files?limit=20"`);

	const uploadExample = $derived(`# 1. Inspect pending uploads — resume one matching size + fingerprint + parent
curl -H "Authorization: Bearer $TELEDRIVE_TOKEN" ${api}/uploads

# 2. Check which parts are already stored
curl -H "Authorization: Bearer $TELEDRIVE_TOKEN" ${api}/uploads/<uploadId>

# 3. Start a new upload (fingerprint is optional but enables discovery)
curl -X POST ${api}/uploads \\
  -H "Authorization: Bearer $TELEDRIVE_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{"name":"backup.tar","size":1048576,"mime":"application/x-tar","fingerprint":"<sha256-of-first-1mib>"}'

# 4. PUT only missing parts (binary body, exact partSize except the last)
curl -X PUT "${api}/uploads/<uploadId>/parts/0" \\
  -H "Authorization: Bearer $TELEDRIVE_TOKEN" \\
  -H "Content-Type: application/octet-stream" \\
  --data-binary @part-0.bin

# 5. Finish, or abort with DELETE /api/v1/uploads/<uploadId>
curl -X POST -H "Authorization: Bearer $TELEDRIVE_TOKEN" \\
  ${api}/uploads/<uploadId>/complete`);

	const importExample = $derived(`# Remote URL upload (returns 202 + background job)
curl -X POST ${api}/imports \\
  -H "Authorization: Bearer $TELEDRIVE_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{"url":"https://example.com/releases/app.zip","parentId":null}'

# Telegram post import (copy in place; needs Telegram bot configured)
curl -X POST ${api}/imports \\
  -H "Authorization: Bearer $TELEDRIVE_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{"link":"https://t.me/channel/123","chatId":"-1001234567890"}'

# Poll a job until status is "done" or "error"
curl -H "Authorization: Bearer $TELEDRIVE_TOKEN" ${api}/imports/<jobId>`);

	const rcloneExample = $derived(`[teledrive]
type = webdav
url = ${origin}/dav/
vendor = other
user = user
pass = tgd_your_token

rclone lsd teledrive:
rclone sync ./photos teledrive:photos --transfers 4 --checksum`);

	const cliExample = $derived(`curl -fsSL ${origin}/install.sh | bash -s -- --token tgd_your_token --url ${origin}

teledrive whoami
teledrive put ./backup.tar --parent <folderId>
teledrive sync ./photos --parent <folderId> --delete

# Interrupted put/sync resumes pending parts on the next run.`);

	const rangeExample = $derived(`# First chunk (5 bytes of a 10-byte file); server replies 308 with Range: bytes=0-4
curl -X PUT ${dav}resume.bin \\
  -u user:tgd_your_token \\
  -H "Content-Range: bytes 0-4/10" \\
  -H "Content-Type: application/octet-stream" \\
  --data-binary @chunk-1.bin

# Continue from the returned offset
curl -X PUT ${dav}resume.bin \\
  -u user:tgd_your_token \\
  -H "Content-Range: bytes 5-9/10" \\
  -H "Content-Type: application/octet-stream" \\
  --data-binary @chunk-2.bin

# Ask how much has arrived (308 while incomplete, 404 if no upload exists)
curl -I -u user:tgd_your_token ${dav}resume.bin`);

	const webdavMethods = [
		['OPTIONS', 'Capabilities and allowed methods.'],
		['GET / HEAD', 'Download a file (Range supported).'],
		['PUT', 'Stream a whole file, or upload by Content-Range chunks.'],
		['DELETE', 'Move a file or folder to trash.'],
		['PROPFIND', 'List folder contents as WebDAV XML.'],
		['MKCOL', 'Create a folder.'],
		['MOVE', 'Rename or move a file/folder.']
	];

	const methodClass = (method) => {
		if (method === 'GET' || method === 'HEAD') return 'border-accent/40 bg-accent/10 text-accent';
		if (method === 'POST') return 'border-success/40 bg-success/10 text-success';
		if (method === 'PUT' || method === 'PATCH') return 'border-warning/40 bg-warning/10 text-warning';
		if (method === 'DELETE') return 'border-danger/40 bg-danger/10 text-danger';
		return 'border-rule bg-paper-3 text-ink-2';
	};
</script>

<svelte:head>
	<title>API documentation — {data.siteName || 'TeleDrive'}</title>
	<meta
		name="description"
		content="TeleDrive API documentation: token auth, files, resumable uploads, remote URL and Telegram imports, WebDAV/rclone and CLI."
	/>
</svelte:head>

<div class="min-h-screen bg-paper text-ink">
	<header class="sticky top-0 z-40 border-b border-rule bg-paper/90 backdrop-blur">
		<div class="mx-auto flex h-[4.25rem] w-full max-w-[76rem] items-center justify-between px-6 sm:px-8">
			<a href="/" class="flex items-center gap-2" aria-label="TeleDrive home">
				<Logo size={28} textClass="text-[1.2rem]" />
			</a>
			<nav class="flex items-center gap-1 sm:gap-3" aria-label="Site">
				<a
					href={isSignedIn ? '/drive' : '/login'}
					class="hidden rounded-full px-3 py-1.5 text-[12.5px] font-medium text-ink-2 transition-colors hover:text-ink sm:inline-flex"
				>
					{isSignedIn ? 'My Drive' : 'Sign in'}
				</a>
				<a
					href="/drive/helper"
					class="hidden rounded-full px-3 py-1.5 text-[12.5px] font-medium text-ink-2 transition-colors hover:text-ink sm:inline-flex"
				>
					Helper
				</a>
				<ThemeToggle />
			</nav>
		</div>
	</header>

	<div class="mx-auto max-w-[76rem] px-6 py-10 sm:px-8 lg:py-14">
		<div class="max-w-3xl">
			<p class="flex items-center gap-2 text-[11.5px] font-medium uppercase tracking-[0.14em] text-ink-2">
				<Terminal size={13} /> Developer docs
			</p>
			<h1 class="display mt-3 text-[clamp(2rem,5vw,3.4rem)] leading-[0.98] tracking-tight">
				TeleDrive API
			</h1>
			<p class="mt-4 text-[14px] leading-relaxed text-ink-2">
				Drive your Telegram-backed storage from scripts, CI, rclone, or another app. Uploads are
				resumable at the chunk level, and large files can be fetched from a URL or copied from a
				Telegram post without re-uploading them.
			</p>
			<div class="mt-6 flex flex-wrap items-center gap-2">
				<span class="inline-flex items-center gap-2 rounded-full border border-rule bg-paper-2 px-3 py-1.5 text-[12px] text-ink-2">
					<span class="font-medium text-ink">Base URL</span>
					<code class="num">{api}</code>
				</span>
				<button
					type="button"
					class="btn btn-ghost gap-1.5 px-2.5 py-1.5 text-[12px]"
					onclick={() => copy(api, 'hero-base')}
				>
					{#if copied === 'hero-base'}<Check size={13} />{:else}<Copy size={13} />{/if}
					Copy
				</button>
			</div>
		</div>

		<div class="mt-10 flex gap-10 lg:mt-14">
			<aside class="hidden w-56 shrink-0 lg:block">
				<nav class="sticky top-24 space-y-1" aria-label="On this page">
					<p class="mb-2 px-2 text-[11px] font-medium uppercase tracking-[0.12em] text-ink-2">On this page</p>
					{#each toc as item}
						<a
							href={`#${item.id}`}
							class="block rounded-[8px] px-2 py-1.5 text-[12.5px] text-ink-2 transition-colors hover:bg-paper-2 hover:text-ink"
						>
							{item.label}
						</a>
					{/each}
					<a
						href="/drive/helper"
						class="mt-4 flex items-center gap-1.5 rounded-[8px] px-2 py-1.5 text-[12px] font-medium text-accent hover:underline"
					>
						<ArrowLeft size={12} /> Token helper
					</a>
				</nav>
			</aside>

			<main class="min-w-0 flex-1 space-y-8">
				<section id="auth" class="scroll-mt-24 rounded-[14px] border border-rule bg-[var(--shell)] p-6 sm:p-8">
					<div class="flex items-start gap-3">
						<span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-rule bg-paper-2 text-ink-2">
							<KeyRound size={16} />
						</span>
						<div>
							<h2 class="display text-[1.5rem] leading-tight">Authentication</h2>
							<p class="mt-1 text-[12.5px] leading-relaxed text-ink-2">
								Create an API token on the Helper page after signing in. Send it as a Bearer
								token or an <code class="code-inline">x-api-key</code> header. Tokens can be
								revoked at any time.
							</p>
						</div>
					</div>
					<div class="mt-5 grid gap-3 sm:grid-cols-2">
						<div class="rounded-[10px] border border-rule bg-paper-2 p-4">
							<p class="text-[11.5px] font-medium uppercase tracking-[0.1em] text-ink-2">Bearer header</p>
							<code class="mt-2 block break-all text-[12px] text-ink">Authorization: Bearer tgd_…</code>
						</div>
						<div class="rounded-[10px] border border-rule bg-paper-2 p-4">
							<p class="text-[11.5px] font-medium uppercase tracking-[0.1em] text-ink-2">API key header</p>
							<code class="mt-2 block break-all text-[12px] text-ink">x-api-key: tgd_…</code>
						</div>
					</div>
					<p class="mt-4 text-[12px] leading-relaxed text-ink-2">
						Authenticated calls return JSON. Unauthenticated calls return
						<code class="code-inline">401</code> with <code class="code-inline">{`{ "error": "...", "code": "no_token" }`}</code>.
						WebDAV uses HTTP Basic auth: any username works, and the password is the API token.
					</p>
				</section>

				<section id="quick-start" class="scroll-mt-24 rounded-[14px] border border-rule bg-[var(--shell)] p-6 sm:p-8">
					<div class="flex items-start gap-3">
						<span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-rule bg-paper-2 text-ink-2">
							<Terminal size={16} />
						</span>
						<div>
							<h2 class="display text-[1.5rem] leading-tight">Quick start</h2>
							<p class="mt-1 text-[12.5px] text-ink-2">Check your identity, quota, and drive with curl.</p>
						</div>
					</div>
					<div class="relative mt-5">
						<button
							type="button"
							class="btn btn-ghost absolute right-2 top-2 gap-1 px-2 py-1 text-[11px]"
							onclick={() => copy(quickStart, 'quick-start')}
						>
							{#if copied === 'quick-start'}<Check size={12} />{:else}<Copy size={12} />{/if}
							{copied === 'quick-start' ? 'Copied' : 'Copy'}
						</button>
						<pre class="overflow-x-auto rounded-[10px] border border-rule bg-paper-2 p-4 pr-20 text-[11.5px] leading-relaxed"><code>{quickStart}</code></pre>
					</div>
				</section>

				<section id="files" class="scroll-mt-24 rounded-[14px] border border-rule bg-[var(--shell)] p-6 sm:p-8">
					<div class="flex items-start gap-3">
						<span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-rule bg-paper-2 text-ink-2">
							<FolderTree size={16} />
						</span>
						<div>
							<h2 class="display text-[1.5rem] leading-tight">Files</h2>
							<p class="mt-1 text-[12.5px] text-ink-2">Browse, upload small files, rename, star, trash and download.</p>
						</div>
					</div>
					<div class="mt-5 overflow-x-auto rounded-[10px] border border-rule">
						<table class="w-full border-collapse text-left text-[12px]">
							<thead class="bg-paper-2 text-[11px] uppercase tracking-[0.08em] text-ink-2">
								<tr>
									<th class="px-3 py-2.5 font-medium">Method</th>
									<th class="px-3 py-2.5 font-medium">Path</th>
									<th class="px-3 py-2.5 font-medium">Purpose</th>
								</tr>
							</thead>
							<tbody>
								{#each fileEndpoints as endpoint}
									<tr class="border-t border-rule align-top">
										<td class="whitespace-nowrap px-3 py-3">
											<span class="inline-flex rounded-full border px-2 py-0.5 text-[10.5px] font-semibold {methodClass(endpoint.method)}">
												{endpoint.method}
											</span>
										</td>
										<td class="whitespace-nowrap px-3 py-3"><code class="text-[11.5px] text-ink">{endpoint.path}</code></td>
										<td class="px-3 py-3 leading-relaxed text-ink-2">{endpoint.desc}</td>
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
					<p class="mt-4 text-[12px] leading-relaxed text-ink-2">
						Multipart uploads above <code class="code-inline">32 MB</code> are rejected with
						<code class="code-inline">413 too_large_for_multipart</code>; use the resumable upload
						API below instead. Folder creation accepts JSON:
						<code class="code-inline">{`{ "kind": "folder", "name": "Photos", "parentId": null }`}</code>.
					</p>
				</section>

				<section id="uploads" class="scroll-mt-24 rounded-[14px] border border-rule bg-[var(--shell)] p-6 sm:p-8">
					<div class="flex items-start gap-3">
						<span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-rule bg-paper-2 text-ink-2">
							<UploadCloud size={16} />
						</span>
						<div>
							<h2 class="display text-[1.5rem] leading-tight">Resumable uploads</h2>
							<p class="mt-1 text-[12.5px] text-ink-2">
								Interrupted API uploads resume by re-sending only the missing parts. Concurrent
								part uploads are safe; re-sending an already stored index replaces that part.
							</p>
						</div>
					</div>
					<div class="mt-5 overflow-x-auto rounded-[10px] border border-rule">
						<table class="w-full border-collapse text-left text-[12px]">
							<thead class="bg-paper-2 text-[11px] uppercase tracking-[0.08em] text-ink-2">
								<tr>
									<th class="px-3 py-2.5 font-medium">Method</th>
									<th class="px-3 py-2.5 font-medium">Path</th>
									<th class="px-3 py-2.5 font-medium">Purpose</th>
								</tr>
							</thead>
							<tbody>
								<tr class="border-t border-rule align-top">
									<td class="px-3 py-3"><span class="inline-flex rounded-full border px-2 py-0.5 text-[10.5px] font-semibold {methodClass('GET')}">GET</span></td>
									<td class="whitespace-nowrap px-3 py-3"><code class="text-[11.5px]">/uploads</code></td>
									<td class="px-3 py-3 text-ink-2">List pending uploads for this token owner.</td>
								</tr>
								<tr class="border-t border-rule align-top">
									<td class="px-3 py-3"><span class="inline-flex rounded-full border px-2 py-0.5 text-[10.5px] font-semibold {methodClass('POST')}">POST</span></td>
									<td class="whitespace-nowrap px-3 py-3"><code class="text-[11.5px]">/uploads</code></td>
									<td class="px-3 py-3 text-ink-2">Start an upload: <code class="code-inline">{`{ name, size, parentId?, mime?, fingerprint? }`}</code>.</td>
								</tr>
								<tr class="border-t border-rule align-top">
									<td class="px-3 py-3"><span class="inline-flex rounded-full border px-2 py-0.5 text-[10.5px] font-semibold {methodClass('GET')}">GET</span></td>
									<td class="whitespace-nowrap px-3 py-3"><code class="text-[11.5px]">/uploads/{'{id}'}</code></td>
									<td class="px-3 py-3 text-ink-2">Read upload status and received part indexes.</td>
								</tr>
								<tr class="border-t border-rule align-top">
									<td class="px-3 py-3"><span class="inline-flex rounded-full border px-2 py-0.5 text-[10.5px] font-semibold {methodClass('PUT')}">PUT</span></td>
									<td class="whitespace-nowrap px-3 py-3"><code class="text-[11.5px]">/uploads/{'{id}'}/parts/{'{index}'}</code></td>
									<td class="px-3 py-3 text-ink-2">Send raw part bytes. Body must be exactly partSize, except the final part.</td>
								</tr>
								<tr class="border-t border-rule align-top">
									<td class="px-3 py-3"><span class="inline-flex rounded-full border px-2 py-0.5 text-[10.5px] font-semibold {methodClass('POST')}">POST</span></td>
									<td class="whitespace-nowrap px-3 py-3"><code class="text-[11.5px]">/uploads/{'{id}'}/complete</code></td>
									<td class="px-3 py-3 text-ink-2">Publish when every index is present. Returns <code class="code-inline">{`{ file }`}</code>.</td>
								</tr>
								<tr class="border-t border-rule align-top">
									<td class="px-3 py-3"><span class="inline-flex rounded-full border px-2 py-0.5 text-[10.5px] font-semibold {methodClass('DELETE')}">DELETE</span></td>
									<td class="whitespace-nowrap px-3 py-3"><code class="text-[11.5px]">/uploads/{'{id}'}</code></td>
									<td class="px-3 py-3 text-ink-2">Abort and remove stored parts.</td>
								</tr>
							</tbody>
						</table>
					</div>

					<h3 class="mt-6 text-[13px] font-semibold text-ink">Upload object</h3>
					<div class="mt-2 overflow-x-auto rounded-[10px] border border-rule">
						<table class="w-full border-collapse text-left text-[12px]">
							<thead class="bg-paper-2 text-[11px] uppercase tracking-[0.08em] text-ink-2">
								<tr>
									<th class="px-3 py-2 font-medium">Field</th>
									<th class="px-3 py-2 font-medium">Type</th>
									<th class="px-3 py-2 font-medium">Meaning</th>
								</tr>
							</thead>
							<tbody>
								{#each uploadFields as [field, type, meaning]}
									<tr class="border-t border-rule">
										<td class="whitespace-nowrap px-3 py-2.5"><code class="text-[11.5px]">{field}</code></td>
										<td class="whitespace-nowrap px-3 py-2.5 text-ink-2">{type}</td>
										<td class="px-3 py-2.5 text-ink-2">{meaning}</td>
									</tr>
								{/each}
							</tbody>
						</table>
					</div>

					<div class="relative mt-5">
						<button
							type="button"
							class="btn btn-ghost absolute right-2 top-2 gap-1 px-2 py-1 text-[11px]"
							onclick={() => copy(uploadExample, 'upload-example')}
						>
							{#if copied === 'upload-example'}<Check size={12} />{:else}<Copy size={12} />{/if}
							{copied === 'upload-example' ? 'Copied' : 'Copy'}
						</button>
						<pre class="overflow-x-auto rounded-[10px] border border-rule bg-paper-2 p-4 pr-20 text-[11.5px] leading-relaxed"><code>{uploadExample}</code></pre>
					</div>
					<p class="mt-4 text-[12px] leading-relaxed text-ink-2">
						Send the same <code class="code-inline">fingerprint</code> (SHA-256 of the first 1 MiB)
						and size on every retry to find a pending upload from <code class="code-inline">GET /uploads</code>.
						The bundled CLI does this automatically.
					</p>
				</section>

				<section id="imports" class="scroll-mt-24 rounded-[14px] border border-rule bg-[var(--shell)] p-6 sm:p-8">
					<div class="flex items-start gap-3">
						<span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-rule bg-paper-2 text-ink-2">
							<Link2 size={16} />
						</span>
						<div>
							<h2 class="display text-[1.5rem] leading-tight">Remote URL &amp; Telegram imports</h2>
							<p class="mt-1 text-[12.5px] leading-relaxed text-ink-2">
								Both sources run as background jobs. Start one with <code class="code-inline">POST /imports</code>,
								then poll <code class="code-inline">GET /imports/{'{id}'}</code>.
							</p>
						</div>
					</div>
					<div class="mt-5 grid gap-3 sm:grid-cols-2">
						<div class="rounded-[10px] border border-rule bg-paper-2 p-4">
							<p class="text-[12px] font-semibold text-ink">Remote URL</p>
							<p class="mt-1 text-[12px] leading-relaxed text-ink-2">
								POST <code class="code-inline">{`{ "url": "https://…", "parentId": null, "name": null }`}</code>.
								Public HTTP(S) only; private, local, link-local and reserved addresses are blocked.
							</p>
						</div>
						<div class="rounded-[10px] border border-rule bg-paper-2 p-4">
							<p class="text-[12px] font-semibold text-ink">Telegram post link</p>
							<p class="mt-1 text-[12px] leading-relaxed text-ink-2">
								POST <code class="code-inline">{`{ "link": "https://t.me/…", "chatId": "…" }`}</code>.
								Copies the message in place; no bytes pass through TeleDrive. Requires the server's Telegram bot to be configured.
							</p>
						</div>
					</div>
					<h3 class="mt-6 text-[13px] font-semibold text-ink">Job object</h3>
					<div class="mt-2 overflow-x-auto rounded-[10px] border border-rule">
						<table class="w-full border-collapse text-left text-[12px]">
							<thead class="bg-paper-2 text-[11px] uppercase tracking-[0.08em] text-ink-2">
								<tr>
									<th class="px-3 py-2 font-medium">Field</th>
									<th class="px-3 py-2 font-medium">Type</th>
									<th class="px-3 py-2 font-medium">Meaning</th>
								</tr>
							</thead>
							<tbody>
								{#each jobFields as [field, type, meaning]}
									<tr class="border-t border-rule">
										<td class="whitespace-nowrap px-3 py-2.5"><code class="text-[11.5px]">{field}</code></td>
										<td class="whitespace-nowrap px-3 py-2.5 text-ink-2">{type}</td>
										<td class="px-3 py-2.5 text-ink-2">{meaning}</td>
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
					<div class="relative mt-5">
						<button
							type="button"
							class="btn btn-ghost absolute right-2 top-2 gap-1 px-2 py-1 text-[11px]"
							onclick={() => copy(importExample, 'import-example')}
						>
							{#if copied === 'import-example'}<Check size={12} />{:else}<Copy size={12} />{/if}
							{copied === 'import-example' ? 'Copied' : 'Copy'}
						</button>
						<pre class="overflow-x-auto rounded-[10px] border border-rule bg-paper-2 p-4 pr-20 text-[11.5px] leading-relaxed"><code>{importExample}</code></pre>
					</div>
				</section>

				<section id="webdav" class="scroll-mt-24 rounded-[14px] border border-rule bg-[var(--shell)] p-6 sm:p-8">
					<div class="flex items-start gap-3">
						<span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-rule bg-paper-2 text-ink-2">
							<Cloud size={16} />
						</span>
						<div>
							<h2 class="display text-[1.5rem] leading-tight">WebDAV &amp; rclone</h2>
							<p class="mt-1 text-[12.5px] leading-relaxed text-ink-2">
								Mount TeleDrive at <code class="code-inline">{dav}</code> using HTTP Basic auth
								(username ignored, password = API token).
							</p>
						</div>
					</div>
					<div class="mt-5 overflow-x-auto rounded-[10px] border border-rule">
						<table class="w-full border-collapse text-left text-[12px]">
							<thead class="bg-paper-2 text-[11px] uppercase tracking-[0.08em] text-ink-2">
								<tr>
									<th class="px-3 py-2.5 font-medium">Method</th>
									<th class="px-3 py-2.5 font-medium">Purpose</th>
								</tr>
							</thead>
							<tbody>
								{#each webdavMethods as [method, purpose]}
									<tr class="border-t border-rule">
										<td class="whitespace-nowrap px-3 py-3"><span class="inline-flex rounded-full border px-2 py-0.5 text-[10.5px] font-semibold {methodClass(method.split(' ')[0])}">{method}</span></td>
										<td class="px-3 py-3 leading-relaxed text-ink-2">{purpose}</td>
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
					<p class="mt-4 text-[12px] leading-relaxed text-ink-2">
						Whole-file PUTs stream to disk without buffering the file in memory. Resumable PUTs
						send <code class="code-inline">Content-Range: bytes start-end/total</code>; the server
						answers <code class="code-inline">308</code> with <code class="code-inline">Range: bytes=0-…</code>
						until the last chunk arrives, then publishes the file and replaces any existing file
						of the same name. Out-of-order chunks return <code class="code-inline">409</code>;
						too-large totals return <code class="code-inline">413</code>.
					</p>
					<div class="relative mt-5">
						<button
							type="button"
							class="btn btn-ghost absolute right-2 top-2 gap-1 px-2 py-1 text-[11px]"
							onclick={() => copy(rangeExample, 'range-example')}
						>
							{#if copied === 'range-example'}<Check size={12} />{:else}<Copy size={12} />{/if}
							{copied === 'range-example' ? 'Copied' : 'Copy'}
						</button>
						<pre class="overflow-x-auto rounded-[10px] border border-rule bg-paper-2 p-4 pr-20 text-[11.5px] leading-relaxed"><code>{rangeExample}</code></pre>
					</div>
					<div class="relative mt-4">
						<button
							type="button"
							class="btn btn-ghost absolute right-2 top-2 gap-1 px-2 py-1 text-[11px]"
							onclick={() => copy(rcloneExample, 'rclone-example')}
						>
							{#if copied === 'rclone-example'}<Check size={12} />{:else}<Copy size={12} />{/if}
							{copied === 'rclone-example' ? 'Copied' : 'Copy'}
						</button>
						<pre class="overflow-x-auto rounded-[10px] border border-rule bg-paper-2 p-4 pr-20 text-[11.5px] leading-relaxed"><code>{rcloneExample}</code></pre>
					</div>
				</section>

				<section id="cli" class="scroll-mt-24 rounded-[14px] border border-rule bg-[var(--shell)] p-6 sm:p-8">
					<div class="flex items-start gap-3">
						<span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-rule bg-paper-2 text-ink-2">
							<Terminal size={16} />
						</span>
						<div>
							<h2 class="display text-[1.5rem] leading-tight">CLI</h2>
							<p class="mt-1 text-[12.5px] leading-relaxed text-ink-2">
								The TeleDrive CLI resumes interrupted <code class="code-inline">put</code> and
								<code class="code-inline">sync</code> runs automatically by matching pending
								uploads, and retries dropped chunks.
							</p>
						</div>
					</div>
					<div class="relative mt-5">
						<button
							type="button"
							class="btn btn-ghost absolute right-2 top-2 gap-1 px-2 py-1 text-[11px]"
							onclick={() => copy(cliExample, 'cli-example')}
						>
							{#if copied === 'cli-example'}<Check size={12} />{:else}<Copy size={12} />{/if}
							{copied === 'cli-example' ? 'Copied' : 'Copy'}
						</button>
						<pre class="overflow-x-auto rounded-[10px] border border-rule bg-paper-2 p-4 pr-20 text-[11.5px] leading-relaxed"><code>{cliExample}</code></pre>
					</div>
					<p class="mt-4 text-[12px] leading-relaxed text-ink-2">
						The CLI reads <code class="code-inline">TELEDRIVE_TOKEN</code> and
						<code class="code-inline">TELEDRIVE_URL</code>, or stores credentials in
						<code class="code-inline">~/.config/teledrive/config.json</code>.
					</p>
				</section>

				<section id="errors" class="scroll-mt-24 rounded-[14px] border border-rule bg-[var(--shell)] p-6 sm:p-8">
					<div class="flex items-start gap-3">
						<span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-rule bg-paper-2 text-ink-2">
							<TriangleAlert size={16} />
						</span>
						<div>
							<h2 class="display text-[1.5rem] leading-tight">Errors &amp; limits</h2>
							<p class="mt-1 text-[12.5px] leading-relaxed text-ink-2">
								Errors are JSON <code class="code-inline">{`{ "error": "message", "code"?: "..." }`}</code>
								for API routes; WebDAV returns a plain response.
							</p>
						</div>
					</div>
					<div class="mt-5 grid gap-2 sm:grid-cols-2">
						<div class="rounded-[10px] border border-rule bg-paper-2 p-3 text-[12px]"><code class="font-semibold">400</code> <span class="text-ink-2">Invalid input or malformed request.</span></div>
						<div class="rounded-[10px] border border-rule bg-paper-2 p-3 text-[12px]"><code class="font-semibold">401</code> <span class="text-ink-2">Missing or invalid API token.</span></div>
						<div class="rounded-[10px] border border-rule bg-paper-2 p-3 text-[12px]"><code class="font-semibold">404</code> <span class="text-ink-2">File, upload or import job not found.</span></div>
						<div class="rounded-[10px] border border-rule bg-paper-2 p-3 text-[12px]"><code class="font-semibold">409</code> <span class="text-ink-2">Upload incomplete, already finished, or partial range out of order.</span></div>
						<div class="rounded-[10px] border border-rule bg-paper-2 p-3 text-[12px]"><code class="font-semibold">413</code> <span class="text-ink-2">Exceeds MAX_FILE_SIZE, or multipart over 32 MB.</span></div>
						<div class="rounded-[10px] border border-rule bg-paper-2 p-3 text-[12px]"><code class="font-semibold">416</code> <span class="text-ink-2">Invalid Range on download.</span></div>
						<div class="rounded-[10px] border border-rule bg-paper-2 p-3 text-[12px]"><code class="font-semibold">429</code> <span class="text-ink-2">Rate limited; back off and retry.</span></div>
						<div class="rounded-[10px] border border-rule bg-paper-2 p-3 text-[12px]"><code class="font-semibold">5xx</code> <span class="text-ink-2"> Transient server or upstream Telegram error; retry the part.</span></div>
					</div>
					<div class="mt-5 space-y-1.5 text-[12px] leading-relaxed text-ink-2">
						<p><span class="font-medium text-ink">Multipart threshold:</span> 32 MB. Use the resumable upload API above it.</p>
						<p><span class="font-medium text-ink">Part size:</span> configured by <code class="code-inline">TELEGRAM_CHUNK_SIZE</code> (default 8 MiB).</p>
						<p><span class="font-medium text-ink">Maximum file size:</span> <code class="code-inline">MAX_FILE_SIZE</code>, default 4 GiB.</p>
						<p><span class="font-medium text-ink">Pending uploads:</span> swept after <code class="code-inline">PENDING_TTL_MS</code> (default 7 days) when unreferenced.</p>
					</div>
				</section>

				<div class="flex flex-wrap items-center justify-between gap-3 border-t border-rule pt-6 text-[12px] text-ink-2">
					<a href="/" class="inline-flex items-center gap-1.5 hover:text-ink">
						<ArrowLeft size={13} /> Back to {data.siteName || 'TeleDrive'}
					</a>
					<a href={isSignedIn ? '/drive/helper' : '/login'} class="font-medium text-accent hover:underline">
						{isSignedIn ? 'Create an API token in Helper' : 'Sign in to create an API token'}
					</a>
				</div>
			</main>
		</div>
	</div>
</div>
