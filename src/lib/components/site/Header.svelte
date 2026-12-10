<script lang="ts">
	import Search from '@lucide/svelte/icons/search'
	import { APP_CATEGORIES } from '$lib/data/apps'
	import type { AnyCategoryId } from '$lib/data/catalogue'
	import { appsHash, browseHash, router } from '$lib/stores/route.svelte'
	import { palette } from '$lib/stores/palette.svelte'
	import ThemeToggle from './ThemeToggle.svelte'
	import Wordmark from './Wordmark.svelte'
	import { cn } from '$lib/utils.js'

	const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)
	const hint = isMac ? '⌘K' : 'Ctrl K'

	const packageLinks: { label: string; category: AnyCategoryId | 'all' }[] = [
		{ label: 'All packages', category: 'all' },
		{ label: 'Agents', category: 'agents' },
		{ label: 'Configuration', category: 'config' },
		{ label: 'Containers', category: 'containers' },
		{ label: 'Data', category: 'serialization' },
		{ label: 'Databases', category: 'databases' },
		{ label: 'Logging', category: 'logging' },
		{ label: 'Networking', category: 'networking' },
		{ label: 'System', category: 'system' },
		{ label: 'Utilities', category: 'utilities' },
		{ label: 'Web', category: 'web' },
	]

	const route = $derived(router.current)
	const inApps = $derived(route.name === 'apps' || route.name === 'app')
	const inModules = $derived(route.name === 'browse' || route.name === 'package')

	// the two catalogues are the site's top level; the category rail below belongs to whichever one the reader is in
	const primary = $derived([
		{ label: 'Apps', short: 'Apps', href: appsHash(), current: inApps },
		{ label: 'Packages', short: 'Packages', href: '#/browse', current: inModules },
	])

	// moving between package categories keeps the search, tag and sort the reader already chose
	const rail = $derived.by(() => {
		if (inApps) {
			const query = router.apps
			return {
				label: 'App categories',
				links: [{ label: 'All apps', id: 'all' }, ...APP_CATEGORIES.map((c) => ({ label: c.name, id: c.id as string }))].map((link) => ({
					label: link.label,
					href: appsHash({ ...query, category: link.id as never }),
					current: route.name === 'apps' && query.category === link.id,
				})),
			}
		}
		if (inModules) {
			const query = router.browse
			return {
				label: 'Package categories',
				links: packageLinks.map((link) => ({
					label: link.label,
					href: browseHash({ ...query, category: link.category }),
					current: route.name === 'browse' && route.query.category === link.category,
				})),
			}
		}
		return null
	})

	const linkClass = (current: boolean) =>
		cn(
			'shrink-0 rounded-md px-2.5 py-1 text-sm transition-colors',
			current ? 'bg-accent text-accent-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
		)
</script>

<header class="sticky top-0 z-40 w-full bg-background">
	<div class="mx-auto flex h-12 max-w-[96rem] items-center gap-2 px-3">
		<a href="#/" class="group flex items-center rounded-md px-1" aria-label="neoc-pkgs home">
			<Wordmark />
		</a>

		<nav class="ml-2 flex items-center gap-0.5 sm:ml-3" aria-label="Catalogues">
			{#each primary as link (link.label)}
				<a href={link.href} aria-current={link.current ? 'page' : undefined} class={cn(linkClass(link.current), 'font-medium')}>
					<span class="sm:hidden">{link.short}</span><span class="hidden sm:inline">{link.label}</span>
				</a>
			{/each}
		</nav>

		{#if rail}
			<nav class="ml-1 hidden items-center gap-0.5 border-l border-border pl-3 xl:flex" aria-label={rail.label}>
				{#each rail.links as link (link.label)}
					<a href={link.href} aria-current={link.current ? 'page' : undefined} class={linkClass(link.current)}>
						{link.label}
					</a>
				{/each}
			</nav>
		{/if}

		<div class="ml-auto flex items-center gap-1.5">
			<button
				type="button"
				onclick={() => palette.show()}
				class="flex h-8 items-center gap-2 rounded-md bg-card px-2.5 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
				aria-label="Search apps and packages"
				aria-keyshortcuts="Control+K Meta+K /"
			>
				<Search class="size-4" />
				<span class="hidden sm:inline">Search</span>
				<kbd class="hidden rounded bg-muted px-1.5 py-0.5 font-mono text-[0.65rem] sm:inline">{hint}</kbd>
			</button>
			<ThemeToggle />
			<a
				href="https://github.com/flying-dice"
				target="_blank"
				rel="noreferrer"
				class="hidden h-8 items-center rounded-md px-2.5 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground md:inline-flex"
			>
				flying-dice
			</a>
		</div>
	</div>

	<!-- below xl the category rail drops to its own scrollable row -->
	{#if rail}
		<div class="xl:hidden">
			<nav class="mx-auto flex max-w-[96rem] gap-0.5 overflow-x-auto px-3 pb-2 [scrollbar-width:none]" aria-label={rail.label}>
				{#each rail.links as link (link.label)}
					<a href={link.href} aria-current={link.current ? 'page' : undefined} class={linkClass(link.current)}>
						{link.label}
					</a>
				{/each}
			</nav>
		</div>
	{/if}
</header>
