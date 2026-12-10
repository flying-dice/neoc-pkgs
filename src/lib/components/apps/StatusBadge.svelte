<script lang="ts">
	import { STATUS_LABELS, type AppStatus } from '$lib/app-releases'
	import { cn } from '$lib/utils.js'

	interface Props {
		status: AppStatus
		/** shown after the label, in mono: the version of the release the status describes */
		version?: string | null
		class?: string
	}

	let { status, version = null, class: className = '' }: Props = $props()

	// the dot repeats what the words say, so colour is never the only signal
	const DOT: Record<AppStatus, string> = {
		release: 'bg-(--health-ok)',
		preview: 'bg-primary',
		source: 'bg-muted-foreground/50',
		planned: 'border border-dashed border-muted-foreground bg-transparent',
		unknown: 'border border-muted-foreground bg-transparent',
	}
</script>

<span class={cn('inline-flex max-w-full items-center gap-1.5 rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-foreground', className)}>
	<span class={cn('size-1.5 shrink-0 rounded-full', DOT[status])} aria-hidden="true"></span>
	<span class="shrink-0">{STATUS_LABELS[status]}</span>
	{#if version}<span class="truncate font-mono font-normal text-muted-foreground">v{version}</span>{/if}
</span>
