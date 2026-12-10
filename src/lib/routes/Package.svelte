<script lang="ts">
	import { onMount } from 'svelte'
	import ArrowRight from '@lucide/svelte/icons/arrow-right'
	import ExternalLink from '@lucide/svelte/icons/external-link'
	import Star from '@lucide/svelte/icons/star'
	import { Badge } from '$lib/components/ui/badge/index.js'
	import { Button } from '$lib/components/ui/button/index.js'
	import * as Tabs from '$lib/components/ui/tabs/index.js'
	import CodeBlock from '$lib/components/store/CodeBlock.svelte'
	import ModuleHealth from '$lib/components/store/ModuleHealth.svelte'
	import InstallPanel from '$lib/components/store/InstallPanel.svelte'
	import PackageCard from '$lib/components/store/PackageCard.svelte'
	import Readme from '$lib/components/store/Readme.svelte'
	import { CATEGORY_ICONS } from '$lib/components/site/icons'
	import { categoryOf, type PackageEntry } from '$lib/data/packages'
	import { catalog } from '$lib/stores/catalog.svelte'
	import { router } from '$lib/stores/route.svelte'
	import { formatBytes, relativeDate } from '$lib/data/install'
	import { healthFor } from '$lib/health'
	import { resolveRelease } from '$lib/health-view'

	interface Props {
		entry: PackageEntry
	}

	let { entry }: Props = $props()

	const live = $derived(catalog.for(entry))
	const category = $derived(categoryOf(entry.category))
	const Icon = $derived(CATEGORY_ICONS[entry.category])
	const related = $derived(
		catalog.native.filter((other) => other.category === entry.category && other.library !== entry.library).slice(0, 3),
	)
	const release = $derived(live.release)
	// live stable tag, else the verified synced report, else the curated version
	const resolved = $derived(resolveRelease(entry, release, healthFor(entry)?.report))
	const version = $derived(resolved.version)
	// the neoc the chosen release was tested against; otherwise the curated source SDK (default branch) is shown, labelled as such
	const tested = $derived(resolved.tested)
	const neoc = $derived(tested ?? entry.neoc)
	// one quiet list: the curated tags first, then any GitHub topics not already named
	const labels = $derived([...new Set([...entry.tags, ...(live.info?.topics ?? [])])])
	const sections = $derived.by(() => {
		const list = [
			{ id: 'readme', label: 'README' },
			{ id: 'usage', label: 'Usage' },
		]
		if (entry.api.length) list.push({ id: 'api', label: 'API' })
		if (entry.notes.length) list.push({ id: 'notes', label: `Before installing · ${entry.notes.length}` })
		if (release) list.push({ id: 'assets', label: 'Release assets' })
		return list
	})
	let section = $state('readme')
	// the hash router owns the URL, so the Install button scrolls and focuses instead of linking to `#install`
	function goToInstall() {
		const panel = document.getElementById('install')
		const heading = document.getElementById('install-heading')
		if (!panel || !heading) return
		const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
		// the panel carries the scroll margin that clears the sticky header
		panel.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' })
		heading.focus({ preventScroll: true })
	}
	// the landing page links to `#/p/<library>?install`; the router ignores the query, so open on the install panel
	onMount(() => {
		if (window.location.hash.endsWith('?install')) requestAnimationFrame(goToInstall)
	})
	const currentSection = $derived(sections.some((x) => x.id === section) ? section : 'readme')
</script>

<svelte:head>
	<title>@{entry.name} — neoc-pkgs</title>
	<meta name="description" content={entry.summary} />
</svelte:head>

<div class="mx-auto max-w-6xl px-4 py-8 sm:py-10">
	<nav aria-label="Breadcrumb" class="mb-6 flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
		<a href="#/browse" class="hover:text-foreground">Packages</a>
		<span aria-hidden="true">/</span>
		<a href="#/browse?cat={entry.category}" class="hover:text-foreground">{category.name}</a>
		<span aria-hidden="true">/</span>
		<span class="text-foreground" aria-current="page">{entry.name}</span>
	</nav>

	<div class="grid gap-8 lg:grid-cols-[minmax(0,1fr)_18rem] lg:gap-10">
		<div class="min-w-0 space-y-8">
			<header class="space-y-4">
				<div class="flex items-start gap-3.5">
					<span class="flex size-11 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-foreground">
						<Icon class="size-5" />
					</span>
					<div class="min-w-0 space-y-1">
						<h1 class="text-2xl font-semibold tracking-tight">@{entry.name}</h1>
						<p class="text-pretty text-muted-foreground">{entry.summary}</p>
					</div>
				</div>

				<div class="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-muted-foreground">
					{#if version}
						<Badge variant="secondary" class="font-mono">v{version}</Badge>
					{:else}
						<Badge variant="outline">unreleased</Badge>
					{/if}
					<span title={tested ? 'the published release was tested on this neoc' : 'neoc SDK pinned by the default branch'}>{tested ? 'neoc' : 'Source SDK'} <span class="font-mono text-foreground">{neoc}</span></span>
					<span>{entry.license}</span>
					{#if live.info}
						<span class="inline-flex items-center gap-1"><Star class="size-3.5" /> {live.info.stars}</span>
						<span>pushed {relativeDate(live.info.pushedAt)}</span>
					{/if}
				</div>

				<div class="flex flex-wrap items-center gap-2">
					<Button class="h-9 px-3.5" onclick={goToInstall}>Install</Button>
					<Button
						href={`https://github.com/flying-dice/${entry.repo}`}
						target="_blank"
						rel="noreferrer"
						variant="outline"
						class="h-9 px-3.5"
					>
						Repository <ExternalLink class="size-3.5" />
					</Button>
					{#if entry.upstream}
						<Button href={entry.upstream.url} target="_blank" rel="noreferrer" variant="ghost" class="h-9 px-3 text-muted-foreground">
							Wraps {entry.upstream.name} <ExternalLink class="size-3.5" />
						</Button>
					{/if}
				</div>
			</header>

			<ModuleHealth {entry} />

			<InstallPanel {entry} />

			<Tabs.Root value={currentSection} onValueChange={(value) => (section = value)} class="gap-4">
				<Tabs.List variant="line" class="h-auto max-w-full flex-wrap justify-start border-b border-border p-0">
					{#each sections as t (t.id)}
						<Tabs.Trigger value={t.id} class="h-9 flex-none px-3.5 data-active:text-primary group-data-[variant=line]/tabs-list:data-active:after:bg-primary">
							{t.label}
						</Tabs.Trigger>
					{/each}
				</Tabs.List>

				<Tabs.Content value="readme" class="pt-2">
					<Readme repo={entry.repo} />
				</Tabs.Content>

				<Tabs.Content value="usage" class="pt-2">
					<CodeBlock code={entry.example} language="luau" maxHeight="26rem" />
				</Tabs.Content>

				{#if entry.api.length}
					<Tabs.Content value="api" class="pt-2">
						<ul class="grid gap-2 sm:grid-cols-2">
							{#each entry.api as signature}
								<li class="break-words rounded-lg bg-card px-3 py-2 font-mono text-xs ring-1 ring-border">{signature}</li>
							{/each}
						</ul>
					</Tabs.Content>
				{/if}

				{#if entry.notes.length}
					<Tabs.Content value="notes" class="pt-2">
						<ul class="space-y-3">
							{#each entry.notes as note}
								<li class="flex gap-3 rounded-lg bg-card p-4 text-sm leading-relaxed text-muted-foreground ring-1 ring-border">
									<span class="mt-2 size-1.5 shrink-0 rounded-full bg-primary/60"></span>
									<span>{note}</span>
								</li>
							{/each}
						</ul>
					</Tabs.Content>
				{/if}

				{#if release}
					<Tabs.Content value="assets" class="space-y-2 pt-2">
						<p class="text-xs text-muted-foreground">Release <span class="font-mono">{release.tag}</span></p>
						<div class="overflow-x-auto rounded-lg bg-card ring-1 ring-border">
							<table class="w-full text-sm">
								<tbody>
									{#each release.assets as asset (asset.name)}
										<tr class="border-b border-border/70 last:border-0">
											<td class="px-4 py-2.5 font-mono text-xs">
												<a class="hover:underline" href={asset.url} target="_blank" rel="noreferrer">{asset.name}</a>
											</td>
											<td class="px-4 py-2.5 text-right text-xs text-muted-foreground">{formatBytes(asset.size)}</td>
											<td class="px-4 py-2.5 text-right text-xs text-muted-foreground">{asset.downloads} downloads</td>
										</tr>
									{/each}
								</tbody>
							</table>
						</div>
					</Tabs.Content>
				{/if}
			</Tabs.Root>
		</div>

		<aside class="min-w-0 space-y-8 lg:sticky lg:top-24 lg:self-start">
			{#if related.length}
				<div class="space-y-3">
					<h2 class="text-sm font-medium">Also in {category.name}</h2>
					{#each related as other (other.library)}
						<PackageCard entry={other} showCategory={false} />
					{/each}
					<a href="#/browse?cat={entry.category}" class="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
						All of {category.name} <ArrowRight class="size-4" />
					</a>
				</div>
			{/if}

			{#if labels.length}
				<div class="space-y-2">
					<h2 class="text-sm font-medium">Tags</h2>
					<div class="flex flex-wrap gap-1.5">
						{#each labels as label}
							<a
								href={`#/browse?tag=${encodeURIComponent(label)}`}
								class="rounded-full bg-muted px-2.5 py-0.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
							>
								{label}
							</a>
						{/each}
					</div>
				</div>
			{/if}
		</aside>
	</div>
</div>
