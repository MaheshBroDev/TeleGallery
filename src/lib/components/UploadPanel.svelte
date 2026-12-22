<script>
	import { onMount } from 'svelte';
	import { uploader } from '#lib/uploader.svelte.js';
	import { formatBytes } from '#lib/format.js';
	import { ChevronDown, Pause, Play, X } from 'lucide-svelte';

	let resumeTarget = $state(null);
	let resumeInput = $state();

	onMount(() => uploader.restore());

	function pickResume(entry) {
		resumeTarget = entry;
		resumeInput?.click();
	}

	async function onResumeChosen(event) {
		const file = event.target.files?.[0];
		const entry = resumeTarget;
		resumeTarget = null;
		event.target.value = '';
		if (file && entry) await uploader.resumeWithFile(file, entry);
	}

	function partProgress(entry) {
		return entry.totalParts ? Math.min(100, Math.round((entry.received / entry.totalParts) * 100)) : 0;
	}

	function itemProgress(item) {
		return item.size ? Math.min(100, Math.round((item.loaded / item.size) * 100)) : 0;
	}

	function visiblePending() {
		return uploader.pending.filter(
			(entry) => !uploader.items.some((item) => item.fileId === entry.fileId)
		);
	}
</script>

{#if uploader.hasWork}
	<div
		class="fixed bottom-4 left-1/2 z-50 w-[min(23rem,calc(100vw-2rem))] -translate-x-1/2 sm:left-auto sm:right-4 sm:translate-x-0"
	>
		<input class="hidden" type="file" bind:this={resumeInput} onchange={onResumeChosen} />
		<div class="border border-rule bg-paper-2 shadow-[0_24px_60px_-32px_rgba(25,23,18,0.65)]">
			<button
				class="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left"
				onclick={() => (uploader.open = !uploader.open)}
			>
				<div class="min-w-0" aria-live="polite">
					<p class="text-[12px] font-medium text-ink-2">
						{#if uploader.active}
							Uploading · {uploader.active} file{uploader.active > 1 ? 's' : ''}
						{:else if uploader.pausedCount}
							Paused · {uploader.pausedCount} file{uploader.pausedCount > 1 ? 's' : ''}
						{:else if visiblePending().length}
							{visiblePending().length} upload{visiblePending().length > 1 ? 's' : ''} waiting to resume
						{:else}
							Uploads complete
						{/if}
					</p>
					<div class="mt-1.5 flex items-center gap-2">
						<span class="relative block h-[3px] w-28">
							<span class="absolute inset-x-0 top-1/2 border-t border-dashed border-rule-strong"></span>
							{#if uploader.active || uploader.pausedCount}
								<span class="absolute left-0 top-0 h-[3px] bg-accent transition-all" style="width:{uploader.totalProgress}%"></span>
							{/if}
						</span>
						<span class="text-[12px] text-ink-2">
							{#if uploader.active || uploader.pausedCount}{uploader.totalProgress}%{:else}—{/if}
						</span>
					</div>
				</div>
				<ChevronDown size={14} class="shrink-0 text-ink-2 transition {uploader.open ? '' : 'rotate-180'}" />
			</button>

			{#if uploader.open}
				<ul class="max-h-72 divide-y divide-rule overflow-y-auto border-t border-rule">
					{#each visiblePending() as entry (entry.fileId)}
						<li class="px-3.5 py-3">
							<div class="flex items-start justify-between gap-3">
								<div class="min-w-0">
									<p class="truncate text-[13px] text-ink">{entry.name}</p>
									<p class="text-[12px] text-ink-2">
										{formatBytes(entry.size)} · {entry.received} of {entry.totalParts} parts here
									</p>
								</div>
								<div class="flex shrink-0 items-center gap-2">
									<button
										class="inline-flex min-h-11 items-center rounded-full border border-rule px-3 text-[12px] font-medium text-ink transition-colors hover:border-accent hover:text-accent"
										onclick={() => pickResume(entry)}
									>
										Resume
									</button>
									<button
										class="grid h-11 w-11 place-items-center text-ink-2 transition-colors hover:text-danger"
										onclick={() => uploader.discard(entry)}
										aria-label="Discard {entry.name}"
									>
										<X size={13} />
									</button>
								</div>
							</div>
							<div class="relative mt-2 h-[3px]">
								<span class="absolute inset-x-0 top-1/2 border-t border-dashed border-rule-strong"></span>
								<span class="absolute left-0 top-0 h-[3px] bg-accent" style="width:{partProgress(entry)}%"></span>
							</div>
						</li>
					{/each}

					{#each uploader.items as item (item.id)}
						<li class="flex items-start gap-2.5 px-3.5 py-2.5">
							<span
								class="mt-1.5 h-1.5 w-1.5 shrink-0 {item.status === 'done'
									? 'bg-success'
									: item.status === 'error'
										? 'bg-danger'
										: item.status === 'paused'
											? 'bg-warn'
											: 'bg-accent'}"
							></span>
							<div class="min-w-0 flex-1">
								<div class="flex items-center justify-between gap-2">
									<p class="truncate text-[13px] text-ink">{item.name}</p>
									{#if item.status === 'uploading'}
										<button
											class="grid h-11 w-11 shrink-0 place-items-center rounded-full text-ink-2 transition-colors hover:text-ink"
											onclick={() => uploader.pause(item.id)}
											aria-label="Pause {item.name}"
										>
											<Pause size={12} />
										</button>
									{:else if item.status === 'paused'}
										<button
											class="grid h-11 w-11 shrink-0 place-items-center rounded-full text-ink-2 transition-colors hover:text-ink"
											onclick={() => uploader.resume(item.id)}
											aria-label="Resume {item.name}"
										>
											<Play size={12} />
										</button>
									{/if}
								</div>
								<p class="text-[12px] text-ink-2">
									{#if item.status === 'error'}
										<span class="text-danger">{item.error}</span>
									{:else if item.status === 'done'}
										{formatBytes(item.size)} · Saved
									{:else if item.status === 'paused'}
										{formatBytes(item.loaded)} / {formatBytes(item.size)} · Paused
									{:else}
										{formatBytes(item.loaded)} / {formatBytes(item.size)}
									{/if}
								</p>
								{#if item.status !== 'error' && item.status !== 'done'}
									<div class="relative mt-1.5 h-[3px]">
										<span class="absolute inset-x-0 top-1/2 border-t border-dashed border-rule-strong"></span>
										<span class="absolute left-0 top-0 h-[3px] bg-accent" style="width:{itemProgress(item)}%"></span>
									</div>
								{/if}
							</div>
						</li>
					{/each}
				</ul>
			{/if}

			<div class="flex justify-end border-t border-rule px-3 py-1.5">
				<button
					class="inline-flex min-h-11 items-center px-2 text-[12px] text-ink-2 transition-colors hover:text-ink"
					onclick={() => uploader.clearFinished()}
				>
					Clear finished
				</button>
			</div>
		</div>
	</div>
{/if}
