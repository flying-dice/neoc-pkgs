<script lang="ts">
	import { untrack } from 'svelte'
	import Search from '@lucide/svelte/icons/search'
	import SearchX from '@lucide/svelte/icons/search-x'
	import X from '@lucide/svelte/icons/x'
	import AppCard from '$lib/components/apps/AppCard.svelte'
	import { Button } from '$lib/components/ui/button/index.js'
	import { Input } from '$lib/components/ui/input/index.js'
	import { appView } from '$lib/app-facts'
	import { isFiltered, searchApps } from '$lib/app-catalog'
	import { STATUS_LABELS, STATUS_ORDER, type AppStatus } from '$lib/app-releases'
	import { APP_CATEGORIES, APPS, CONSOLE_MANUAL_URL, type AppCategoryId } from '$lib/data/apps'
	import { browseHash, EMPTY_BROWSE } from '$lib/routing'
	import { router, type AppsQuery } from '$lib/stores/route.svelte'
	import { cn } from '$lib/utils.js'

	const query = $derived(router.apps)
	const hits = $derived(searchApps(query, appView))
	const filtered = $derived(isFiltered(query))

	// The URL is the source of truth for the text; the box writes back after a short pause. The effect below must
	// depend on the hash alone: reading `text` inside it would re-run it on every keystroke and put old text back.
	let text = $state(router.apps.q)
	let timer: ReturnType<typeof setTimeout> | undefined
	/** the text our own pending write is about to put in the hash, so its echo is not mistaken for a navigation */
	let written: string | null = null

	function cancel() {
		if (timer) clearTimeout(timer)
		timer = undefined
		written = null
	}
	$effect(() => cancel)
	$effect(() => {
		const next = router.apps.q
		untrack(() => {
			if (written !== null && next === written) {
				written = null // the echo of our own write: the box already holds this or newer text
				return
			}
			// the hash changed by itself (a link, back, a reset): it wins, and an outstanding write must not undo it
			cancel()
			if (next !== text) text = next
		})
	})

	function onInput(event: Event) {
		const value = (event.currentTarget as HTMLInputElement).value
		text = value
		if (timer) clearTimeout(timer)
		timer = setTimeout(() => {
			timer = undefined
			if (value !== router.apps.q) written = value
			router.patchApps({ q: value })
		}, 120)
	}

	/** change a filter without losing text typed in the last 120 ms */
	function patch(change: Partial<AppsQuery>) {
		cancel()
		router.patchApps({ q: text, ...change })
	}

	function clearText() {
		cancel()
		text = ''
		router.patchApps({ q: '' })
	}

	function reset() {
		cancel()
		text = ''
		router.patchApps({ q: '', category: 'all', status: 'all' })
	}

	// only the statuses some app really has are offered, so a filter never promises an empty list
	const present = $derived(new Set(APPS.map((app) => appView(app).status)))
	const statuses = $derived(STATUS_ORDER.filter((s) => present.has(s) || s === query.status))

	const categories: { id: AppCategoryId | 'all'; name: string }[] = [{ id: 'all', name: 'All' }, ...APP_CATEGORIES.map((c) => ({ id: c.id, name: c.name }))]
	const statusOptions = $derived<{ id: AppStatus | 'all'; name: string }[]>([
		{ id: 'all', name: 'Any' },
		...statuses.map((s) => ({ id: s, name: STATUS_LABELS[s] })),
	])

	const chip = (on: boolean) =>
		cn(
			'rounded-full px-3 py-1 text-sm transition-colors',
			on ? 'bg-accent text-accent-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
		)
</script>

<svelte:head>
	<title>neocloud apps · neoc-pkgs</title>
	<meta
		name="description"
		content="The neocloud apps catalogue: search every app, see whether it is a release, a preview or source only, and how to install it from your console."
	/>
</svelte:head>

<div class="mx-auto max-w-6xl px-4 py-10 sm:py-14">
	<header class="max-w-2xl space-y-3">
		<h1 class="text-3xl font-semibold tracking-tight sm:text-4xl">neocloud apps</h1>
		<p class="text-pretty text-base leading-relaxed text-muted-foreground">
			Apps you add to a neocloud node from GitHub release archives. Each page says what an app does, what it cannot do yet, and how
			to install it from your console.
			<a class="text-foreground underline underline-offset-2" href={CONSOLE_MANUAL_URL} target="_blank" rel="noreferrer noopener">Console manual</a>
		</p>
	</header>

	<div role="search" class="mt-8 space-y-5">
		<div class="relative max-w-xl">
			<Search class="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
			<Input
				type="search"
				value={text}
				oninput={onInput}
				placeholder="Search apps"
				aria-label="Search neocloud apps"
				class="h-11 rounded-xl border-transparent bg-muted pl-10 pr-10 text-base md:text-sm"
			/>
			{#if text}
				<button
					type="button"
					onclick={clearText}
					class="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
					aria-label="Clear search text"
				>
					<X class="size-4" />
				</button>
			{/if}
		</div>

		<div class="space-y-3">
			<div class="flex flex-wrap items-center gap-x-3 gap-y-1.5" role="group" aria-labelledby="apps-category-label">
				<span id="apps-category-label" class="w-16 text-xs font-medium text-muted-foreground">Category</span>
				<div class="flex flex-wrap gap-1">
					{#each categories as item (item.id)}
						<button
							type="button"
							class={chip(query.category === item.id)}
							aria-pressed={query.category === item.id}
							onclick={() => patch({ category: item.id })}
						>
							{item.name}
						</button>
					{/each}
				</div>
			</div>
			<div class="flex flex-wrap items-center gap-x-3 gap-y-1.5" role="group" aria-labelledby="apps-status-label">
				<span id="apps-status-label" class="w-16 text-xs font-medium text-muted-foreground">Status</span>
				<div class="flex flex-wrap gap-1">
					{#each statusOptions as item (item.id)}
						<button
							type="button"
							class={chip(query.status === item.id)}
							aria-pressed={query.status === item.id}
							onclick={() => patch({ status: item.id })}
						>
							{item.name}
						</button>
					{/each}
				</div>
			</div>
		</div>
	</div>

	<div class="mt-8 flex min-h-8 items-center justify-between gap-3">
		<p class="text-sm text-muted-foreground" role="status" aria-live="polite">
			{hits.length === 0 ? 'No apps match' : hits.length === 1 ? '1 app' : `${hits.length} apps`}{filtered ? ' for these filters' : ''}
		</p>
		{#if filtered}
			<Button variant="ghost" size="sm" class="text-muted-foreground" onclick={reset}>Reset search and filters</Button>
		{/if}
	</div>

	{#if hits.length === 0}
		<div class="mt-4 flex flex-col items-center gap-3 rounded-2xl bg-card px-6 py-16 text-center ring-1 ring-border">
			<SearchX class="size-8 text-muted-foreground" aria-hidden="true" />
			<h2 class="text-base font-semibold">
				{query.q.trim() ? `No app matches “${query.q.trim()}”` : 'No app matches these filters'}
			</h2>
			<p class="max-w-md text-sm leading-relaxed text-muted-foreground">
				{#if filtered}
					Try fewer words, another category or status, or reset the search.
				{/if}
				{#if query.q.trim()}
					Packages are searched separately.
				{/if}
			</p>
			<div class="flex flex-wrap justify-center gap-2">
				<Button onclick={reset} class="h-9 px-3.5">Reset search and filters</Button>
				{#if query.q.trim()}
					<Button href={browseHash({ ...EMPTY_BROWSE, q: query.q.trim() })} variant="outline" class="h-9 px-3.5">
						Search packages for “{query.q.trim()}”
					</Button>
				{/if}
			</div>
		</div>
	{:else}
		<ul class="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-label="neocloud apps">
			{#each hits as hit (hit.app.slug)}
				<li><AppCard app={hit.app} class="h-full" /></li>
			{/each}
		</ul>
	{/if}
</div>
