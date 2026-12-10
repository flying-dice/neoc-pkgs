<script lang="ts">
	import { onMount } from 'svelte'
	import ExternalLink from '@lucide/svelte/icons/external-link'
	import AppIcon from '$lib/components/apps/AppIcon.svelte'
	import AppInstall from '$lib/components/apps/AppInstall.svelte'
	import StatusBadge from '$lib/components/apps/StatusBadge.svelte'
	import Readme from '$lib/components/store/Readme.svelte'
	import { Button } from '$lib/components/ui/button/index.js'
	import { appView } from '$lib/app-facts'
	import { publicUrl } from '$lib/base'
	import {
		appCategoryOf,
		appRepoUrl,
		DESIGN_APPROVED,
		previewDirectoryUrl,
		previewSourceUrl,
		previewUrl,
		type AppEntry,
	} from '$lib/data/apps'
	import { appsHash } from '$lib/routing'

	interface Props {
		app: AppEntry
	}

	let { app }: Props = $props()

	const view = $derived(appView(app))
	const category = $derived(appCategoryOf(app.category))
	const install = $derived(view.install)
	const caps = $derived(app.capabilities)

	// the hash router owns the URL, so the Install button scrolls and focuses instead of linking to `#install`
	function goToInstall() {
		const panel = document.getElementById('install')
		const heading = document.getElementById('install-heading')
		if (!panel || !heading) return
		const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
		panel.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' })
		heading.focus({ preventScroll: true })
	}
	// `#/apps/<slug>?install` opens on the install panel
	onMount(() => {
		if (window.location.hash.endsWith('?install')) requestAnimationFrame(goToInstall)
	})
</script>

<svelte:head>
	<title>{app.name} — neocloud app · neoc-pkgs</title>
	<meta name="description" content={app.summary} />
</svelte:head>

<div class="mx-auto max-w-6xl px-4 py-8 sm:py-12">
	<nav aria-label="Breadcrumb" class="mb-8 flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
		<a href={appsHash()} class="hover:text-foreground">neocloud apps</a>
		<span aria-hidden="true">/</span>
		<a href={appsHash({ category: app.category })} class="hover:text-foreground">{category.name}</a>
		<span aria-hidden="true">/</span>
		<span class="text-foreground" aria-current="page">{app.name}</span>
	</nav>

	<header class="flex flex-col gap-6 sm:flex-row sm:items-start">
		<AppIcon icon={app.icon} size="lg" />
		<div class="min-w-0 flex-1 space-y-3">
			<div class="space-y-1.5">
				<h1 class="text-3xl font-semibold tracking-tight">{app.name}</h1>
				<p class="max-w-2xl text-pretty text-base leading-relaxed text-muted-foreground">{app.summary}</p>
			</div>
			<div class="flex flex-wrap items-center gap-2.5">
				<StatusBadge status={view.status} version={install?.release.version} />
				{#if install}
					<Button class="h-8 px-3" onclick={goToInstall}>Install</Button>
					<Button href={appRepoUrl(app)} target="_blank" rel="noreferrer noopener" variant="ghost" class="h-8 px-3 text-muted-foreground">
						Source <ExternalLink class="size-3.5" />
					</Button>
				{:else}
					<Button href={appRepoUrl(app)} target="_blank" rel="noreferrer noopener" variant="outline" class="h-8 px-3">
						Source <ExternalLink class="size-3.5" />
					</Button>
				{/if}
			</div>
		</div>
	</header>

	<div class="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1fr)_24rem] lg:gap-12">
		<div class="min-w-0 space-y-12">
			<section aria-labelledby="overview-heading" class="space-y-6">
				<h2 id="overview-heading" class="text-lg font-semibold tracking-tight">Overview</h2>

				{#if app.preview}
					<figure class="space-y-3">
						<div class="rounded-2xl bg-card p-2 ring-1 ring-border sm:p-3">
							<img
								src={publicUrl(previewUrl(app.preview))}
								width="1200"
								height="1040"
								loading="lazy"
								decoding="async"
								alt="Design preview of {app.name}: the approved iPhone and iPad layouts side by side."
								class="h-auto w-full rounded-xl"
							/>
						</div>
						<figcaption class="text-xs leading-relaxed text-muted-foreground">
							<strong class="font-medium text-foreground">Design preview.</strong>
							The iPhone and iPad design approved on {DESIGN_APPROVED}, not a screenshot of the shipped app; the release may differ.
							<a class="underline underline-offset-2 hover:text-foreground" href={previewSourceUrl(app.preview)} target="_blank" rel="noreferrer noopener">Source image</a>,
							pinned to a commit of
							<a class="underline underline-offset-2 hover:text-foreground" href={previewDirectoryUrl()} target="_blank" rel="noreferrer noopener">neocloud-apps</a>.
						</figcaption>
					</figure>
				{:else}
					<div class="flex flex-col items-center gap-4 rounded-2xl bg-accent/40 px-6 py-14 text-center ring-1 ring-border">
						<AppIcon icon={app.icon} size="lg" />
						<div class="space-y-1">
							<p class="text-lg font-semibold tracking-tight">{app.name}</p>
							<p class="mx-auto max-w-md text-sm leading-relaxed text-muted-foreground">
								No design preview is published for this app, so none is shown.
							</p>
						</div>
					</div>
				{/if}

				<div class="space-y-3">
					<h3 class="text-sm font-medium">What it does</h3>
					<ul class="space-y-2.5">
						{#each app.highlights as line}
							<li class="flex gap-3 text-sm leading-relaxed text-muted-foreground">
								<span class="mt-2 size-1.5 shrink-0 rounded-full bg-primary/60" aria-hidden="true"></span>
								<span>{line}</span>
							</li>
						{/each}
					</ul>
				</div>

				{#if app.notes.length}
					<div class="space-y-3">
						<h3 class="text-sm font-medium">Before you install</h3>
						<ul class="space-y-3">
							{#each app.notes as note}
								<li class="rounded-xl bg-card p-4 text-sm leading-relaxed text-muted-foreground ring-1 ring-border">{note}</li>
							{/each}
						</ul>
					</div>
				{/if}
			</section>
		</div>

		<aside class="min-w-0 space-y-6 lg:sticky lg:top-20 lg:self-start">
			<AppInstall {app} {view} />

			{#if caps}
				<section aria-labelledby="caps-heading" class="space-y-3 rounded-2xl bg-card p-5 ring-1 ring-border">
					<h2 id="caps-heading" class="text-sm font-semibold tracking-tight">Declared capabilities</h2>
					<ul class="flex flex-wrap gap-1.5">
						{#each caps.apis as api}
							<li class="rounded-md bg-muted px-2 py-0.5 font-mono text-xs">{api}</li>
						{/each}
						{#each caps.resources as resource}
							<li class="rounded-md bg-muted px-2 py-0.5 font-mono text-xs">{resource}</li>
						{/each}
					</ul>
					{#if caps.shares.length}
						<p class="text-xs leading-relaxed text-muted-foreground">
							Shares with {[...new Set(caps.shares.map((s) => s.with))].join(', ')}:
							<span class="font-mono">{caps.shares.map((s) => s.name).join(', ')}</span>.
						</p>
					{/if}
					<p class="text-xs leading-relaxed text-muted-foreground">
						From <span class="font-mono">app/neocloud.json</span> on the default branch. The console shows what the release you pick declares.
					</p>
				</section>
			{/if}

			<div class="flex flex-wrap gap-1.5" aria-label="Tags" role="group">
				{#each app.tags as tag}
					<a
						href={appsHash({ q: tag })}
						class="rounded-full bg-muted px-2.5 py-0.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
					>
						{tag}
					</a>
				{/each}
			</div>
		</aside>
	</div>

	<section aria-labelledby="readme-heading" class="mt-14 max-w-4xl space-y-4">
		<h2 id="readme-heading" class="text-lg font-semibold tracking-tight">README</h2>
		<Readme repo={app.repo} />
	</section>
</div>
