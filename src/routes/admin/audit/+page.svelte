<script>
	import { onMount } from 'svelte';

	let entries = $state([]);
	let actions = $state([]);
	let action = $state('');
	let loading = $state(true);
	let error = $state(null);

	async function load() {
		loading = true;
		try {
			const res = await fetch(`/api/admin/audit?limit=200${action ? '&action=' + encodeURIComponent(action) : ''}`);
			const body = await res.json();
			if (!res.ok) throw new Error(body.error || 'Could not read the log.');
			entries = body.entries;
			actions = body.actions;
		} catch (err) {
			error = err.message;
		} finally {
			loading = false;
		}
	}

	onMount(load);

	const when = (iso) => iso.slice(0, 19).replace('T', ' ');
</script>

<svelte:head>
	<title>Activity · Administration</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<div class="flex flex-wrap items-center gap-2">
	<label class="text-[12px] font-medium text-ink-2" for="action">Action</label>
	<select class="input max-w-[16rem]" id="action" bind:value={action} onchange={load}>
		<option value="">Every action</option>
		{#each actions as row}
			<option value={row.action}>{row.action} ({row.count})</option>
		{/each}
	</select>
	<span class="ml-auto text-[12px] text-ink-3">{entries.length} entries</span>
</div>

{#if error}
	<p class="mt-3 rounded-lg border border-danger/40 bg-danger/6 px-3 py-2 text-[12.5px] text-danger">{error}</p>
{/if}

<section class="card mt-4 overflow-hidden">
	<div class="overflow-x-auto">
		<table class="w-full min-w-[48rem] border-collapse text-left">
			<thead>
				<tr class="border-b border-rule text-[11px] uppercase tracking-[0.12em] text-ink-3">
					<th class="px-4 py-3 font-semibold">When</th>
					<th class="px-3 py-3 font-semibold">Action</th>
					<th class="px-3 py-3 font-semibold">Who</th>
					<th class="px-3 py-3 font-semibold">About</th>
					<th class="px-4 py-3 font-semibold">Detail</th>
				</tr>
			</thead>
			<tbody>
				{#each entries as entry (entry.id)}
					<tr class="border-b border-rule/70 align-top text-[12.5px]">
						<td class="num whitespace-nowrap px-4 py-2.5 text-ink-3">{when(entry.createdAt)}</td>
						<td class="px-3 py-2.5 font-mono text-[11.5px] text-ink">{entry.action}</td>
						<td class="px-3 py-2.5 text-ink-2">{entry.actor}</td>
						<td class="px-3 py-2.5 text-ink-2">{entry.subject || entry.targetName || '—'}</td>
						<td class="max-w-[24rem] truncate px-4 py-2.5 text-ink-3" title={entry.detail || ''}>{entry.detail || '—'}</td>
					</tr>
				{:else}
					<tr>
						<td colspan="5" class="px-4 py-8 text-center text-[13px] text-ink-2">
							{loading ? 'Reading the log…' : 'Nothing recorded for that filter.'}
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
</section>

<p class="mt-3 text-[12px] text-ink-2">
	Append-only. Content reviews appear as <span class="font-mono text-[11.5px]">admin.content.view</span> and include the reason typed at the time.
</p>
