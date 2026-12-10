<script lang="ts">
	import { onMount } from 'svelte'
	import ArrowRight from '@lucide/svelte/icons/arrow-right'
	import ExternalLink from '@lucide/svelte/icons/external-link'
	import { Badge } from '$lib/components/ui/badge/index.js'
	import { Button } from '$lib/components/ui/button/index.js'
	import * as Tabs from '$lib/components/ui/tabs/index.js'
	import CodeBlock from '$lib/components/store/CodeBlock.svelte'
	import PackageCard from '$lib/components/store/PackageCard.svelte'
	import Readme from '$lib/components/store/Readme.svelte'
	import SourceInstall from '$lib/components/store/SourceInstall.svelte'
	import { entryIcon } from '$lib/components/site/icons'
	import { LUAU_PACKAGES, luauCategoryOf, luauCommitUrl, luauReleaseUrl, luauRepoUrl, RUNTIMES, type LuauEntry } from '$lib/data/luau'
	import { browseHash, EMPTY_BROWSE } from '$lib/routing'
	import { upstreamReadme } from '$lib/readme-source'

	interface Props {
		entry: LuauEntry
	}

	let { entry }: Props = $props()

	const category = $derived(luauCategoryOf(entry.category))
	const Icon = $derived(entryIcon(entry))
	const release = $derived(luauReleaseUrl(entry))
	const commit = $derived(luauCommitUrl(entry))
	const repoUrl = $derived(luauRepoUrl(entry))
	const readme = $derived(upstreamReadme(entry.source))
	const checked = $derived(new Date(`${entry.checked}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }))
	// other packages to look at, never the page itself
	const related = $derived(LUAU_PACKAGES.filter((other) => other.slug !== entry.slug).slice(0, 3))

	const sections = $derived.by(() => {
		const list = [{ id: 'readme', label: 'README' }]
		if (entry.examples.length) list.push({ id: 'usage', label: 'Usage' })
		if (entry.notes.length) list.push({ id: 'notes', label: `Notes · ${entry.notes.length}` })
		return list
	})
	let section = $state('readme')
	const currentSection = $derived(sections.some((x) => x.id === section) ? section : 'readme')

	// the hash router owns the URL, so the Install button scrolls and focuses instead of linking to `#install`
	function goToInstall() {
		const panel = document.getElementById('install')
		const heading = document.getElementById('install-heading')
		if (!panel || !heading) return
		const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
		panel.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' })
		heading.focus({ preventScroll: true })
	}
	onMount(() => {
		if (window.location.hash.endsWith('?install')) requestAnimationFrame(goToInstall)
	})
</script>

<svelte:head>
	<title>{entry.name} — neoc-pkgs</title>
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
						<h1 class="text-2xl font-semibold tracking-tight">{entry.name}</h1>
						<p class="text-pretty text-muted-foreground">{entry.summary}</p>
					</div>
				</div>

				<div class="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-muted-foreground">
					{#if entry.version}
						<a href={release ?? undefined} target="_blank" rel="noreferrer noopener" title="the latest tagged release on GitHub">
							<Badge variant="secondary" class="font-mono">{entry.version}</Badge>
						</a>
					{:else if commit && entry.commit}
						<a href={commit} target="_blank" rel="noreferrer noopener" title="the upstream has no tagged release: this is the commit of main the instructions pin">
							<Badge variant="outline" class="font-mono">main @ {entry.commit.slice(0, 7)}</Badge>
						</a>
					{:else}
						<Badge variant="outline" title="the upstream has no tagged release">no tagged release</Badge>
					{/if}
					<span>{entry.license}</span>
					<span title="when the README, release and install pages were read">checked {checked}</span>
				</div>

				<ul class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
					{#each entry.runtimes as runtime (runtime.id)}
						<li>
							<span class="font-mono text-foreground">{RUNTIMES[runtime.id].name}</span>: documented by the upstream{runtime.note ? `, ${runtime.note}` : ''}
						</li>
					{/each}
				</ul>

				<div class="flex flex-wrap items-center gap-2">
					<Button class="h-9 px-3.5" onclick={goToInstall}>Install</Button>
					<Button href={entry.install.docsUrl} target="_blank" rel="noreferrer noopener" variant="outline" class="h-9 px-3.5">
						Install source <ExternalLink class="size-3.5" />
					</Button>
					<Button href={repoUrl} target="_blank" rel="noreferrer noopener" variant="ghost" class="h-9 px-3 text-muted-foreground">
						Repository <ExternalLink class="size-3.5" />
					</Button>
				</div>
			</header>

			<SourceInstall {entry} />

			<Tabs.Root value={currentSection} onValueChange={(value) => (section = value)} class="gap-4">
				<Tabs.List variant="line" class="h-auto max-w-full flex-wrap justify-start border-b border-border p-0">
					{#each sections as t (t.id)}
						<Tabs.Trigger value={t.id} class="h-9 flex-none px-3.5 data-active:text-primary group-data-[variant=line]/tabs-list:data-active:after:bg-primary">
							{t.label}
						</Tabs.Trigger>
					{/each}
				</Tabs.List>

				<Tabs.Content value="readme" class="pt-2">
					{#if readme}<Readme repo={readme} />{/if}
				</Tabs.Content>

				{#if entry.examples.length}
					<Tabs.Content value="usage" class="space-y-4 pt-2">
						{#each entry.examples as example (example.title)}
							<div class="space-y-1.5">
								<p class="text-xs text-muted-foreground">{example.title}, from the upstream documentation</p>
								<CodeBlock code={example.code} language={example.language} maxHeight="26rem" />
							</div>
						{/each}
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
			</Tabs.Root>
		</div>

		<aside class="min-w-0 space-y-8 lg:sticky lg:top-24 lg:self-start">
			{#if related.length}
				<div class="space-y-3">
					<h2 class="text-sm font-medium">More packages</h2>
					{#each related as other (other.slug)}
						<PackageCard entry={other} showCategory={false} />
					{/each}
					<a href="#/browse" class="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
						All packages <ArrowRight class="size-4" />
					</a>
				</div>
			{/if}

			<div class="space-y-2">
				<h2 class="text-sm font-medium">Tags</h2>
				<div class="flex flex-wrap gap-1.5">
					{#each entry.tags as label}
						<a
							href={browseHash({ ...EMPTY_BROWSE, tag: label })}
							class="rounded-full bg-muted px-2.5 py-0.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
						>
							{label}
						</a>
					{/each}
				</div>
			</div>
		</aside>
	</div>
</div>
