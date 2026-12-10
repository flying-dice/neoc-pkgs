<script lang="ts">
	import { Badge } from '$lib/components/ui/badge/index.js'
	import * as Card from '$lib/components/ui/card/index.js'
	import Star from '@lucide/svelte/icons/star'
	import { entryIcon } from '$lib/components/site/icons'
	import { categoryNameOf, entryKey, isLuau, type CatalogEntry } from '$lib/data/catalogue'
	import { catalog } from '$lib/stores/catalog.svelte'
	import { EMPTY } from '$lib/github'
	import { healthFor } from '$lib/health'
	import { resolveRelease } from '$lib/health-view'
	import { packageHash } from '$lib/routing'
	import { cn } from '$lib/utils.js'

	interface Props {
		/** a native module or a source Luau package: each keeps its own facts */
		entry: CatalogEntry
		class?: string
		showCategory?: boolean
		/** `row` is the compact explorer line used on Browse; `card` is the default tile */
		variant?: 'card' | 'row'
	}

	let { entry, class: className = '', showCategory = true, variant = 'card' }: Props = $props()

	const category = $derived(categoryNameOf(entry))
	const Icon = $derived(entryIcon(entry))
	// live GitHub facts, release and health belong to native modules; a source package has none of them and triggers no read
	const live = $derived(isLuau(entry) ? EMPTY : catalog.for(entry))
	// the same chooser the package page and Install use: live tag, else the verified build-time report, else curated
	const release = $derived.by(() => {
		if (isLuau(entry)) return entry.version
		const resolved = resolveRelease(entry, live.release, healthFor(entry)?.report)
		return resolved.version ? `v${resolved.version}` : null
	})
	const href = $derived(packageHash(entryKey(entry)))
	const title = $derived(isLuau(entry) ? entry.name : `@${entry.name}`)
	// a native module without a release is built from source; a source package without one is the default branch
	const noRelease = $derived(isLuau(entry) ? 'Default branch' : 'Source')
</script>

{#if variant === 'row'}
	<a
		{href}
		class={cn(
			'group flex items-start gap-3 rounded-md px-3 py-3 outline-none transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:ring-2 focus-visible:ring-ring',
			className,
		)}
	>
		<span class="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground group-hover:bg-card">
			<Icon class="size-4" />
		</span>
		<div class="min-w-0 flex-1">
			<div class="flex items-baseline gap-2">
				<h3 class="truncate text-sm font-semibold">{title}</h3>
				{#if showCategory}
					<span class="hidden truncate text-xs text-muted-foreground sm:inline">{category}</span>
				{/if}
			</div>
			<p class="mt-0.5 line-clamp-2 text-sm leading-relaxed text-muted-foreground">{entry.summary}</p>
		</div>
		<div class="flex shrink-0 flex-col items-end gap-1.5 pt-0.5">
			{#if release}
				<Badge variant="secondary" class="font-mono text-[0.7rem]">{release}</Badge>
			{:else}
				<span class="text-xs text-muted-foreground">{noRelease}</span>
			{/if}
			{#if live.info}
				<span class="inline-flex items-center gap-1 text-xs text-muted-foreground">
					<Star class="size-3" />
					{live.info.stars}
				</span>
			{/if}
		</div>
	</a>
{:else}
<a
	{href}
	class={cn('group block rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50', className)}
>
	<Card.Root class="h-full gap-3 py-5 transition-shadow [--card-spacing:--spacing(5)] group-hover:ring-primary/40 group-hover:shadow-md group-hover:shadow-primary/5">
		<Card.Content class="flex h-full flex-col gap-3">
			<div class="flex items-center gap-3">
				<span class="flex size-8 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
					<Icon class="size-4" />
				</span>
				<div class="min-w-0">
					<h3 class="truncate text-sm font-semibold">{title}</h3>
					{#if showCategory}
						<p class="truncate text-xs text-muted-foreground">{category}</p>
					{/if}
				</div>
			</div>

			<p class="line-clamp-2 text-sm leading-relaxed text-muted-foreground">{entry.summary}</p>

			<div class="mt-auto flex flex-wrap items-center gap-2 pt-1">
				{#if release}
					<Badge variant="secondary" class="font-mono text-[0.7rem]">{release}</Badge>
				{:else}
					<span class="text-xs text-muted-foreground">{isLuau(entry) ? 'Default branch' : 'Build from source'}</span>
				{/if}
				{#if live.info}
					<span class="ml-auto inline-flex items-center gap-1 text-xs text-muted-foreground">
						<Star class="size-3" />
						{live.info.stars}
					</span>
				{/if}
			</div>
		</Card.Content>
	</Card.Root>
</a>
{/if}
