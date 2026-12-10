<script lang="ts">
	import { onMount } from 'svelte'
	import Header from '$lib/components/site/Header.svelte'
	import Footer from '$lib/components/site/Footer.svelte'
	import SearchPalette from '$lib/components/site/SearchPalette.svelte'
	import Home from '$lib/routes/Home.svelte'
	import Browse from '$lib/routes/Browse.svelte'
	import PackagePage from '$lib/routes/Package.svelte'
	import LuauPackage from '$lib/routes/LuauPackage.svelte'
	import Apps from '$lib/routes/Apps.svelte'
	import AppDetail from '$lib/routes/AppDetail.svelte'
	import { findApp } from '$lib/data/apps'
	import { findEntry, isLuau } from '$lib/data/catalogue'
	import { appsHash } from '$lib/routing'
	import { catalog } from '$lib/stores/catalog.svelte'
	import { router } from '$lib/stores/route.svelte'
	import '$lib/stores/theme.svelte'

	// the live half of the native storefront: stars, releases and CI, read from GitHub
	catalog.loadAll()

	const route = $derived(router.current)
	const entry = $derived(route.name === 'package' ? findEntry(route.library) : undefined)
	const missing = $derived(route.name === 'package' && !entry ? route.library : null)
	const app = $derived(route.name === 'app' ? findApp(route.slug) : undefined)

	let main: HTMLElement | undefined = $state()

	// the page a route shows (not its query): a change of page moves focus to the content, so a keyboard or
	// screen-reader user starts reading the new page; typing in a filter changes only the query and never does this
	const page = $derived(route.name === 'package' ? `p:${route.library}` : route.name === 'app' ? `app:${route.slug}` : route.name)
	let shown: string | undefined
	$effect(() => {
		const next = page
		if (shown !== undefined && shown !== next) main?.focus({ preventScroll: true })
		shown = next
	})

	function skip() {
		main?.focus()
		main?.scrollIntoView()
	}

	onMount(() => {
		// a first visit with no hash should read as the landing page
		if (!window.location.hash) history.replaceState(null, '', '#/')
	})
</script>

<!-- the router owns the hash, so "skip to content" is a button, not an in-page link -->
<button
	type="button"
	onclick={skip}
	class="sr-only z-50 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
>
	Skip to content
</button>

<div class="flex min-h-svh flex-col">
	<Header />

	<main bind:this={main} tabindex="-1" class="flex-1 outline-none">
		{#if route.name === 'home'}
			<Home />
		{:else if route.name === 'browse'}
			<Browse />
		{:else if route.name === 'apps'}
			<Apps />
		{:else if route.name === 'app'}
			{#if app}
				<!-- a fresh page per app, so its README and install state start over -->
				{#key app.slug}
					<AppDetail {app} />
				{/key}
			{:else}
				<div class="mx-auto max-w-2xl px-4 py-24 text-center">
					<h1 class="text-xl font-semibold">No such app in the catalogue</h1>
					<p class="mt-2 text-sm text-muted-foreground">
						<span class="font-mono">{route.slug}</span> is not a neocloud app we list. The list is curated by hand, and
						only grows when someone has read the app and decided it belongs.
					</p>
					<a href={appsHash()} class="mt-4 inline-flex text-sm underline">Browse the apps that are here</a>
				</div>
			{/if}
		{:else if route.name === 'package'}
			{#if missing}
				<div class="mx-auto max-w-2xl px-4 py-24 text-center">
					<h1 class="text-xl font-semibold">No such package in the catalogue</h1>
					<p class="mt-2 text-sm text-muted-foreground">
						<span class="font-mono">{missing}</span> is not on the curated list. That is a decision, not a
						bug: the list only grows when someone has read the package and decided it belongs.
					</p>
					<a href="#/browse" class="mt-4 inline-flex text-sm underline">Browse what is here</a>
				</div>
			{:else if route.name === 'package'}
				<!-- a fresh page per package, so the tabs (and the install deep link) start over rather than keeping the last package's state -->
				{#key route.library}
					{#if entry && isLuau(entry)}
						<LuauPackage {entry} />
					{:else if entry}
						<PackagePage {entry} />
					{/if}
				{/key}
			{/if}
		{/if}
	</main>

	<Footer />
</div>

<SearchPalette />
