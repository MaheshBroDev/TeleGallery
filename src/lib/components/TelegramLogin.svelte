<script>
	import { onMount } from 'svelte';

	let { botUsername, enabled, authUrl } = $props();
	let container = $state(null);

	onMount(() => {
		if (!enabled || !botUsername || !container) return;
		const script = document.createElement('script');
		script.src = 'https://telegram.org/js/telegram-widget.js?22';
		script.async = true;
		script.setAttribute('data-telegram-login', botUsername);
		script.setAttribute('data-size', 'large');
		script.setAttribute('data-radius', '4');
		script.setAttribute('data-userpic', 'true');
		script.setAttribute('data-request-access', 'write');
		script.setAttribute('data-auth-url', authUrl);
		container.appendChild(script);
	});
</script>

<div class="flex min-h-[48px] items-center justify-center">
	{#if enabled && botUsername}
		<div bind:this={container}></div>
	{:else}
		<div class="w-full border border-dashed border-rule-strong px-4 py-3.5">
			<p class="text-[12.5px] leading-6 text-ink-2">
			Telegram sign-in is not available right now. Ask the person who invited you to open access.
			</p>
		</div>
	{/if}
</div>
