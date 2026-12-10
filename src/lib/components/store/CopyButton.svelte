<script lang="ts">
	import Check from '@lucide/svelte/icons/check'
	import Copy from '@lucide/svelte/icons/copy'
	import { cn } from '$lib/utils.js'

	interface Props {
		text: string
		label?: string
		/** what is being copied, so the accessible name is "Copy repository" while the button reads "Copy" */
		name?: string
		class?: string
	}

	let { text, label = 'Copy', name = '', class: className = '' }: Props = $props()

	let copied = $state(false)
	let timer: ReturnType<typeof setTimeout> | undefined

	$effect(() => () => {
		if (timer) clearTimeout(timer)
	})

	async function copy() {
		try {
			await navigator.clipboard.writeText(text)
		} catch {
			// clipboard blocked (insecure origin, or permissions): fall back to a selection
			const area = document.createElement('textarea')
			area.value = text
			area.style.position = 'fixed'
			area.style.opacity = '0'
			document.body.append(area)
			area.select()
			document.execCommand?.('copy')
			area.remove()
		}
		copied = true
		if (timer) clearTimeout(timer)
		timer = setTimeout(() => (copied = false), 1600)
	}
</script>

<button
	type="button"
	onclick={copy}
	class={cn(
		'inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-2 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground',
		className,
	)}
	aria-label={copied ? 'Copied' : name ? `${label} ${name}` : label}
>
	{#if copied}
		<Check class="size-3.5" /> Copied
	{:else}
		<Copy class="size-3.5" /> {label}
	{/if}
</button>
<!-- a changed label is not announced by itself -->
<span class="sr-only" role="status">{copied ? 'Copied to the clipboard' : ''}</span>
