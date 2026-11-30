<script>
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import Logo from './Logo.svelte';
	import ThemeToggle from './ThemeToggle.svelte';
	import { Search, Upload, Plus, X, Rows3, LayoutGrid, Link2 } from 'lucide-svelte';

	let {
		title = 'My Drive',
		subtitle = '',
		showUpload = true,
		view = $bindable('list'),
		onUpload,
		onNewFolder,
		onImport,
		data
	} = $props();

	let query = $state(page.url.searchParams.get('q') || '');
	let timer;

	function onInput(e) {
		query = e.target.value;
		clearTimeout(timer);
		timer = setTimeout(() => {
			if (query.trim())
				goto(`/drive/search?q=${encodeURIComponent(query.trim())}`, {
					replace: true,
					reset: false
				});
			else if (page.url.pathname === '/drive/search') goto('/drive', { replace: true, reset: false });
		}, 260);
	}
</script>

<header class="flex h-16 shrink-0 items-center gap-3 border-b border-rule bg-paper/85 px-4 backdrop-blur-md sm:px-6">
	<a href="/drive" class="flex min-h-11 min-w-11 items-center justify-center lg:hidden"><Logo size={25} withText={false} /></a>

	<div class="min-w-0 flex-1">
		<h1 class="display hidden truncate text-[1.15rem] leading-tight text-ink sm:block">{title}</h1>
		{#if subtitle}
			<p class="mt-0.5 hidden truncate text-[12px] text-ink-2 min-[360px]:block">{subtitle}</p>
		{/if}
	</div>

	<div class="relative hidden w-56 shrink-0 sm:block">
		<Search size={13} class="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-2" />
		<input
			class="input h-8 pl-8 pr-7 text-[12.5px]"
			placeholder="Search files"
			bind:value={query}
			oninput={onInput}
		/>
		{#if query}
			<button
				class="absolute right-1.5 top-1/2 -translate-y-1/2 text-ink-2 transition-colors hover:text-ink"
				onclick={() => ((query = ''), onInput({ target: { value: '' } }))}
				aria-label="Clear search"
			>
				<X size={12} />
			</button>
		{/if}
	</div>

	<div class="ml-auto flex shrink-0 items-center gap-1.5">
		<div class="hidden items-center gap-0.5 rounded-[9px] bg-paper-3 p-0.5 sm:flex">
			<button
				class="grid h-6 w-6 place-items-center rounded-[7px] transition-colors max-lg:h-11 max-lg:w-11 {view === 'list' ? 'bg-paper-2 text-ink shadow-sm'
					: 'text-ink-2 hover:text-ink'}"
				onclick={() => (view = 'list')}
				title="List view"
			>
				<Rows3 size={12} strokeWidth={2.1} />
			</button>
			<button
				class="grid h-6 w-6 place-items-center rounded-[7px] transition-colors max-lg:h-11 max-lg:w-11 {view === 'grid' ? 'bg-paper-2 text-ink shadow-sm'
					: 'text-ink-2 hover:text-ink'}"
				onclick={() => (view = 'grid')}
				title="Grid view"
			>
				<LayoutGrid size={12} strokeWidth={2.1} />
			</button>
		</div>

		<div class="lg:hidden"><ThemeToggle compact /></div>

		{#if onNewFolder}
			<button class="icon-btn" onclick={onNewFolder} title="New folder" aria-label="New folder">
				<Plus size={15} strokeWidth={2.1} />
			</button>
		{/if}

		{#if onImport}
			<button class="btn btn-ghost h-8 px-3 text-[12.5px]" onclick={onImport} title="Add from a Telegram link">
				<Link2 size={13} strokeWidth={2.1} />
				<span class="hidden sm:inline">Add link</span>
			</button>
		{/if}

		{#if showUpload}
			<button class="btn btn-primary h-8 px-3 text-[12.5px]" onclick={onUpload} aria-label="Upload">
				<Upload size={13} strokeWidth={2.1} />
				<span class="hidden sm:inline">Upload</span>
			</button>
		{/if}
	</div>
</header>
