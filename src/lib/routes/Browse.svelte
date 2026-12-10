<script lang="ts">
	import PackageCard from '$lib/components/store/PackageCard.svelte'
	import * as Card from '$lib/components/ui/card/index.js'
	import { Button } from '$lib/components/ui/button/index.js'
	import { Separator } from '$lib/components/ui/separator/index.js'
	import Facets from '$lib/components/store/Facets.svelte'
	import { filterCatalog } from '$lib/browse'
	import { ALL_CATEGORIES, ALL_ENTRIES, entryKey, isLuau } from '$lib/data/catalogue'
	import { catalog } from '$lib/stores/catalog.svelte'
	import { router } from '$lib/stores/route.svelte'

	const results = $derived.by(() => {
		const { q, category, tag, sort } = router.browse
		return filterCatalog(catalog.search(q, sort), { category, tag })
	})

	const showsNative = $derived(results.some((entry) => !isLuau(entry)))
	const active = $derived(router.browse)
	const activeCategory = $derived(active.category === 'all' ? null : ALL_CATEGORIES.find((c) => c.id === active.category) ?? null)
</script>

<svelte:head>
	<title>{activeCategory ? `${activeCategory.name} · neoc-pkgs` : 'Packages · neoc-pkgs'}</title>
</svelte:head>

<div class="mx-auto grid max-w-[96rem] gap-2 px-2 pb-2 lg:grid-cols-[18rem_1fr] lg:items-start">
	<aside class="lg:sticky lg:top-14 lg:max-h-[calc(100svh-4rem)] lg:overflow-y-auto">
		<Card.Root class="gap-0 py-0 ring-0">
			<Facets />
			<Separator />
			<div class="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-4 py-3 text-xs text-muted-foreground">
				<p><span class="font-mono text-foreground">{results.length}</span> of {ALL_ENTRIES.length} packages</p>
				<!-- the GitHub notices concern live stars and releases, which only some packages have: shown only when the list holds one -->
				{#if showsNative && catalog.rateLimited}
					<p>GitHub rate limit reached: stars and releases are hidden until the hour resets.</p>
				{:else if showsNative && catalog.errorCount > 0}
					<p>{catalog.errorCount} GitHub reads failed: some stars are missing.</p>
				{/if}
			</div>
		</Card.Root>
	</aside>

	<Card.Root class="min-h-[60svh] gap-0 py-0 ring-0">
		<div class="px-5 pb-4 pt-5">
			<nav aria-label="Breadcrumb" class="mb-2 flex items-center gap-1.5 text-xs text-muted-foreground">
				<a href="#/browse" class="hover:text-foreground">Packages</a>
				{#if activeCategory}
					<span aria-hidden="true">/</span>
					<span class="text-foreground" aria-current="page">{activeCategory.name}</span>
				{/if}
			</nav>
			<h1 class="text-xl font-semibold tracking-tight">{activeCategory ? activeCategory.name : 'Every package'}</h1>
			<p class="mt-1 text-sm text-muted-foreground">
				{#if activeCategory}
					{activeCategory.blurb}
				{:else}
					{ALL_ENTRIES.length} packages, curated by hand.
				{/if}
			</p>
		</div>
		<Separator />

		{#if results.length === 0}
			<div class="p-10 text-center">
				<p class="text-sm text-muted-foreground">Nothing here matches those filters.</p>
				<p class="mt-1 text-xs text-muted-foreground">
					The list is deliberately short — search GitHub for the rest.
				</p>
				<Button
					variant="outline"
					size="sm"
					class="mt-4"
					onclick={() => router.setBrowse({ q: '', category: 'all', tag: null, sort: 'curated' })}
				>
					Clear filters
				</Button>
			</div>
		{:else}
			<ul class="flex flex-col gap-0.5 p-2" aria-label="Packages">
				{#each results as entry (entryKey(entry))}
					<li><PackageCard {entry} variant="row" showCategory={active.category === 'all'} /></li>
				{/each}
			</ul>
		{/if}
	</Card.Root>
</div>
