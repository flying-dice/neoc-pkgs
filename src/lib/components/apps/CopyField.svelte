<script lang="ts">
	import CopyButton from '$lib/components/store/CopyButton.svelte'

	interface Props {
		label: string
		value: string
		/** an optional line under the field */
		hint?: string
	}

	let { label, value, hint }: Props = $props()
</script>

<div class="min-w-0 space-y-1.5">
	<p class="text-xs font-medium text-muted-foreground">{label}</p>
	<div class="flex items-center gap-2 rounded-lg bg-muted/60 py-1 pl-3 pr-1 ring-1 ring-border">
		<code class="min-w-0 flex-1 break-all font-mono text-[0.75rem] select-all">{value}</code>
		<CopyButton text={value} name={label.toLowerCase()} class="shrink-0" />
	</div>
	{#if hint}<p class="text-xs text-muted-foreground">{hint}</p>{/if}
</div>
