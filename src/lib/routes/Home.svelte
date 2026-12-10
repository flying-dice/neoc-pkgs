<script lang="ts">
	import ArrowRight from '@lucide/svelte/icons/arrow-right'
	import Blocks from '@lucide/svelte/icons/blocks'
	import LayoutGrid from '@lucide/svelte/icons/layout-grid'
	import Search from '@lucide/svelte/icons/search'
	import AppCard from '$lib/components/apps/AppCard.svelte'
	import { Button } from '$lib/components/ui/button/index.js'
	import * as Card from '$lib/components/ui/card/index.js'
	import CodeText from '$lib/components/store/CodeText.svelte'
	import PackageCard from '$lib/components/store/PackageCard.svelte'
	import { categoryIcon } from '$lib/components/site/icons'
	import { appView } from '$lib/app-facts'
	import { searchApps } from '$lib/app-catalog'
	import { APPS } from '$lib/data/apps'
	import { PACKAGES, TARGETS } from '$lib/data/packages'
	import { ALL_CATEGORIES, ALL_ENTRIES, curatedCatalog, entryKey } from '$lib/data/catalogue'
	import { LUAU_PACKAGES } from '$lib/data/luau'
	import { appsHash } from '$lib/routing'
	import { catalog } from '$lib/stores/catalog.svelte'
	import { palette } from '$lib/stores/palette.svelte'

	// one featured list: the featured native modules and every Luau package, in the storefront's own order
	const featured = $derived(curatedCatalog([...PACKAGES.filter((entry) => entry.featured), ...LUAU_PACKAGES]))
	// installable apps lead the list; the home page shows the first six, with no images
	const featuredApps = $derived(searchApps({}, appView).slice(0, 6).map((hit) => hit.app))
	const stars = $derived(catalog.starTotal())
	const neocVersions = $derived([...new Set(PACKAGES.map((entry) => entry.neoc))])

	// the hero shows one real module: only functions listed in its own `api` (from_str, to_string) are called
	const example = $derived(PACKAGES.find((entry) => entry.library === 'serde_json'))
	const HERO_EXAMPLE = `local json = require("@serde_json")
local input = '{"name":"ada"}'
local res = assert(json.from_str(input))
local doc = res :: any
print(json.to_string({ name = doc.name }))
-- {"name":"ada"}`

	const steps = [
		{
			title: 'Curated by hand',
			body: 'A package is listed when someone has read its README and decided it belongs. No registry scrape, no popularity contest.',
		},
		{
			title: 'Live stars, verified health',
			body: 'Where a package has them, stars and releases come from GitHub, and the catalogue verifies and includes release health when it builds.',
		},
		{
			title: 'Installed by you',
			body: 'Every package page gives its install instructions, and you run them yourself. Nothing is installed from this site.',
		},
	]
</script>

<svelte:head>
	<title>neoc-pkgs — neocloud apps and packages</title>
	<meta
		name="description"
		content="A hand-curated catalogue of neocloud apps you install from GitHub releases, and packages for Luau: JSON, databases, HTTP, the operating system, containers, agents, logging, configuration and web."
	/>
</svelte:head>

<!-- hero -->
<section class="border-b border-border">
	<div class="mx-auto grid max-w-6xl gap-10 px-4 py-14 lg:grid-cols-[1.05fr_1fr] lg:items-center lg:py-20">
		<div class="neoc-rail min-w-0 space-y-6 pl-5">
			<h1 class="text-balance text-4xl font-semibold leading-[1.1] tracking-tight sm:text-5xl">
				Apps for <span class="neoc-gradient-text">neocloud</span>. Packages for <span class="neoc-gradient-text">neoc</span>.
			</h1>

			<p class="max-w-xl text-pretty text-base leading-relaxed text-muted-foreground">
				A hand-curated catalogue in two parts: apps you add to a neocloud node from GitHub releases, and packages for
				Luau scripts, such as JSON and TOML, SQLite and Postgres, an HTTP client, Docker, logging and a web framework.
				Every entry points at the repository it comes from.
			</p>

			<div class="grid gap-3 sm:grid-cols-2">
				<a
					href={appsHash()}
					class="group flex flex-col gap-2 rounded-xl bg-card p-4 ring-1 ring-border outline-none transition-shadow hover:ring-primary/50 focus-visible:ring-3 focus-visible:ring-ring/60"
				>
					<span class="flex items-center gap-2.5">
						<span class="flex size-8 items-center justify-center rounded-lg bg-accent text-accent-foreground"><LayoutGrid class="size-4" /></span>
						<span class="font-semibold">neocloud apps</span>
						<ArrowRight class="ml-auto size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
					</span>
					<span class="text-sm leading-relaxed text-muted-foreground">Todos, notes, projects, agents and more. See what each does, then install it from your console.</span>
				</a>
				<a
					href="#/browse"
					class="group flex flex-col gap-2 rounded-xl bg-card p-4 ring-1 ring-border outline-none transition-shadow hover:ring-primary/50 focus-visible:ring-3 focus-visible:ring-ring/60"
				>
					<span class="flex items-center gap-2.5">
						<span class="flex size-8 items-center justify-center rounded-lg bg-accent text-accent-foreground"><Blocks class="size-4" /></span>
						<span class="font-semibold">Packages</span>
						<ArrowRight class="ml-auto size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
					</span>
					<span class="text-sm leading-relaxed text-muted-foreground">Libraries for Luau scripts, each with its install steps, its README and, where it has one, verified release health.</span>
				</a>
			</div>

			<div class="flex flex-wrap items-center gap-x-4 gap-y-2">
				<Button variant="outline" class="h-9 px-3.5 text-muted-foreground" onclick={() => palette.show()}>
					<Search /> Search both <kbd class="rounded border border-border px-1.5 py-0.5 font-mono text-[0.65rem]">⌘K</kbd>
				</Button>
				<p class="text-sm text-muted-foreground">
					Source SDK <span class="font-mono">{neocVersions.join(', ')}</span> · {TARGETS.length} targets{#if stars} · {stars} stars{/if}
				</p>
			</div>
		</div>

		{#if example}
			<div class="min-w-0">
				<div class="neoc-frame">
					<Card.Root class="neoc-frame-inner gap-0 py-0 ring-0">
						<div class="flex items-center justify-between gap-3 border-b border-border px-4 py-2.5">
							<span class="font-mono text-xs text-muted-foreground">main.luau</span>
							<a href="#/p/{example.library}" class="font-mono text-xs text-primary hover:underline">@{example.name}</a>
						</div>
						<pre class="overflow-x-auto p-4 font-mono text-[0.75rem] leading-relaxed"><CodeText code={HERO_EXAMPLE} language="luau" /></pre>
						<div class="flex flex-wrap items-center gap-2 border-t border-border bg-muted/50 px-4 py-3">
							<Button href="#/p/{example.library}" size="sm" variant="outline">
								@{example.name} <ArrowRight />
							</Button>
							<Button href="#/p/{example.library}?install" size="sm" variant="ghost" class="text-primary">
								Install
							</Button>
						</div>
					</Card.Root>
				</div>
				<p class="mt-3 text-sm text-muted-foreground">
					A native module has the process's full power, so it is granted by name, per app. Each archive is
					checked against its <span class="font-mono">.sha256</span> before it is unpacked.
				</p>
			</div>
		{/if}
	</div>
</section>

<!-- apps -->
<section class="mx-auto max-w-6xl px-4 py-14">
	<div class="mb-6 flex items-end justify-between gap-4">
		<div>
			<h2 class="text-xl font-semibold tracking-tight">neocloud apps</h2>
			<p class="text-sm text-muted-foreground">Releases first, then previews. Each is installed from its GitHub release.</p>
		</div>
		<a href={appsHash()} class="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
			All {APPS.length} <ArrowRight class="size-4" />
		</a>
	</div>
	<ul class="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
		{#each featuredApps as app (app.slug)}
			<li><AppCard {app} class="h-full" /></li>
		{/each}
	</ul>
</section>

<!-- featured packages -->
<section class="mx-auto max-w-6xl px-4 pb-14">
	<div class="mb-6 flex items-end justify-between gap-4">
		<div>
			<h2 class="text-xl font-semibold tracking-tight">Featured packages</h2>
			<p class="text-sm text-muted-foreground">Where most scripts start.</p>
		</div>
		<a href="#/browse" class="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
			All {ALL_ENTRIES.length} <ArrowRight class="size-4" />
		</a>
	</div>
	<div class="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
		{#each featured as entry (entryKey(entry))}
			<PackageCard {entry} />
		{/each}
	</div>
</section>

<!-- categories -->
<section class="border-y border-border bg-card/60">
	<div class="mx-auto max-w-6xl px-4 py-14">
		<h2 class="mb-6 text-xl font-semibold tracking-tight">Package categories</h2>
		<div class="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
			{#each ALL_CATEGORIES as category (category.id)}
				{@const Icon = categoryIcon(category.id)}
				<a
					href="#/browse?cat={category.id}"
					class="group block rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
				>
					<Card.Root class="h-full gap-2 transition-shadow [--card-spacing:--spacing(5)] group-hover:ring-primary/40 group-hover:shadow-md group-hover:shadow-primary/5">
						<Card.Content class="space-y-2">
							<div class="flex items-center gap-3">
								<span class="flex size-8 items-center justify-center rounded-lg bg-accent text-accent-foreground">
									<Icon class="size-4" />
								</span>
								<h3 class="text-sm font-semibold">{category.name}</h3>
								<span class="ml-auto font-mono text-xs text-muted-foreground">
									{catalog.countByCategory(category.id)}
								</span>
							</div>
							<p class="text-sm leading-relaxed text-muted-foreground">{category.blurb}</p>
						</Card.Content>
					</Card.Root>
				</a>
			{/each}
		</div>
	</div>
</section>

<!-- how -->
<section class="mx-auto max-w-6xl px-4 py-14">
	<h2 class="mb-6 text-xl font-semibold tracking-tight">How a package arrives here</h2>
	<ol class="grid gap-5 sm:grid-cols-3">
		{#each steps as step, i}
			<li class="space-y-1.5">
				<span class="font-mono text-xs text-primary">{String(i + 1).padStart(2, '0')}</span>
				<h3 class="text-sm font-semibold">{step.title}</h3>
				<p class="text-sm leading-relaxed text-muted-foreground">{step.body}</p>
			</li>
		{/each}
	</ol>
</section>
