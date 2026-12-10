<script lang="ts">
	import ExternalLink from '@lucide/svelte/icons/external-link'
	import { Skeleton } from '$lib/components/ui/skeleton/index.js'
	import { loadReadme } from '$lib/readme'
	import { readmeBlobUrl, type ReadmeRef } from '$lib/readme-source'

	interface Props {
		/** whose README this is: a repository under flying-dice (a native module's or an app's), or an allowlisted upstream source */
		repo: ReadmeRef
	}

	let { repo }: Props = $props()

	const source = $derived(readmeBlobUrl(repo))
	// undefined while loading, null when none is available
	let html = $state<string | null | undefined>(undefined)

	$effect(() => {
		let current = true
		html = undefined
		loadReadme(repo).then((result) => {
			if (current) html = result
		})
		return () => {
			current = false
		}
	})
</script>

<div class="space-y-3">
	<div class="flex items-center justify-between gap-3 text-xs text-muted-foreground">
		<span class="font-mono">README.md</span>
		{#if source}
			<a href={source} target="_blank" rel="noreferrer noopener" class="inline-flex items-center gap-1.5 hover:text-foreground">
				View on GitHub <ExternalLink class="size-3.5" />
			</a>
		{/if}
	</div>

	{#if html === undefined}
		<div class="space-y-2" aria-busy="true" aria-label="Loading README">
			<Skeleton class="h-6 w-2/5" />
			<Skeleton class="h-4 w-full" />
			<Skeleton class="h-4 w-11/12" />
			<Skeleton class="h-4 w-4/5" />
		</div>
	{:else if html === null}
		<p class="rounded-lg bg-card p-4 text-sm text-muted-foreground ring-1 ring-border">
			The README is not available offline.{#if source} <a href={source} target="_blank" rel="noreferrer noopener" class="text-foreground underline underline-offset-2">Read it on GitHub</a>.{/if}
		</p>
	{:else}
		<!-- html is built by $lib/markdown: raw HTML escaped, links and images allow-listed, code spans escaped -->
		<article class="readme rounded-lg bg-card p-4 ring-1 ring-border sm:p-6">{@html html}</article>
	{/if}
</div>
