<script lang="ts">
	import Moon from '@lucide/svelte/icons/moon'
	import Sun from '@lucide/svelte/icons/sun'
	import { themeStore } from '$lib/stores/theme.svelte'
</script>

<button
	type="button"
	onclick={() => themeStore.toggle()}
	class="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
	aria-label={themeStore.isDark ? 'Switch to light' : 'Switch to dark'}
	title={themeStore.isDark ? 'Light theme' : 'Dark theme'}
>
	{#if themeStore.isDark}
		<Sun class="size-4" />
	{:else}
		<Moon class="size-4" />
	{/if}
</button>