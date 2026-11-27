<script>
	import '../app.css';
	import { onMount } from 'svelte';
	import { theme } from '#lib/theme.svelte.js';

	let { data, children } = $props();

	onMount(() => theme.init());
</script>

<svelte:head>
	<title>{data.siteName} · Private drive</title>
	<meta
		name="description"
		content="A private place for your files, kept in your own Telegram chat."
	/>
</svelte:head>

{@render children()}
