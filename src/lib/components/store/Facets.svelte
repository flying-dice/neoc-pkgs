<script lang="ts">
	import { untrack } from 'svelte'
	import { Button } from '$lib/components/ui/button/index.js'
	import { Input } from '$lib/components/ui/input/index.js'
	import Search from '@lucide/svelte/icons/search'
	import X from '@lucide/svelte/icons/x'
	import ChevronDown from '@lucide/svelte/icons/chevron-down'
	import { ALL_CATEGORIES, type AnyCategoryId } from '$lib/data/catalogue'
	import { catalog } from '$lib/stores/catalog.svelte'
	import { createQueryBox } from '$lib/query-box'
	import { router, SORTS, type BrowseQuery } from '$lib/stores/route.svelte'
	import { cn } from '$lib/utils.js'

	// The URL is the source of truth for the text; the box writes back after a short pause (see `$lib/query-box`). The
	// effect below depends on the route alone: reading `query` inside it would re-run it on every keystroke.
	let query = $state(router.browse.q)
	const box = createQueryBox({
		initial: router.browse.q,
		read: () => router.browse.q,
		commit: (q) => router.patchBrowse({ q }),
		onText: (text) => (query = text),
	})
	$effect(() => box.cancel)
	$effect(() => {
		// any route change (a category link, back, a reset) wins over a pending write; our own write's echo does not
		router.current
		const next = router.browse.q
		untrack(() => box.sync(next))
	})

	/** change a filter without losing text typed in the last pause */
	function patch(change: Partial<BrowseQuery>) {
		router.patchBrowse({ q: box.flush(), ...change })
	}

	const browse = $derived(router.browse)
	const popularTags = $derived(catalog.tags().slice(0, 8))
	// one list of categories, by function
	const categories = $derived([{ id: 'all', name: 'All packages', count: catalog.all.length }, ...ALL_CATEGORIES.map((c) => ({ id: c.id as string, name: c.name, count: catalog.countByCategory(c.id) }))])

	// tag and sort are the "advanced" filters; categories live in the header rail on a narrow screen
	const activeCount = $derived((browse.tag ? 1 : 0) + (browse.sort !== 'curated' ? 1 : 0))
	let open = $state(false)
	// a tag or sort arriving from the URL should never hide behind a closed disclosure
	$effect(() => {
		if (activeCount > 0) open = true
	})

	function onInput(event: Event) {
		box.input((event.currentTarget as HTMLInputElement).value)
	}

	function clearText() {
		box.clear()
		router.patchBrowse({ q: '' })
	}

	function toggleTag(tag: string) {
		patch({ tag: browse.tag === tag ? null : tag })
	}
</script>

<div class="flex flex-col gap-3 p-3 lg:gap-5 lg:p-4">
	<div class="relative">
		<Search class="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
		<Input
			type="search"
			value={query}
			oninput={onInput}
			placeholder="Filter packages"
			aria-label="Search packages"
			class="h-9 border-transparent bg-muted pl-9 pr-9"
		/>
		{#if query}
			<button
				type="button"
				onclick={clearText}
				class="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
				aria-label="Clear search"
			>
				<X class="size-4" />
			</button>
		{/if}
	</div>

	<Button
		variant="ghost"
		size="sm"
		class="justify-between px-2 lg:hidden"
		aria-expanded={open}
		aria-controls="browse-filters"
		onclick={() => (open = !open)}
	>
		<span>Filters{activeCount > 0 ? ` · ${activeCount} active` : ''}</span>
		<ChevronDown class={cn('size-4 transition-transform', open && 'rotate-180')} />
	</Button>

	<!-- one set of filters: collapsed behind the toggle on mobile, always open from lg up -->
	<div id="browse-filters" class={cn('flex-col gap-5', open ? 'flex' : 'hidden lg:flex')}>
	<!-- on a narrow screen the header rail carries the categories -->
	<div class="hidden lg:block">
		<h2 class="mb-1.5 px-2 text-xs font-medium text-muted-foreground">Categories</h2>
		<ul class="flex flex-col gap-px" aria-label="Category">
			{#each categories as item (item.id)}
				<li>
					<button
						type="button"
						onclick={() => patch({ category: item.id as AnyCategoryId | 'all' })}
						aria-current={browse.category === item.id ? 'true' : undefined}
						class={cn(
							'relative flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-sm transition-colors',
							browse.category === item.id
								? 'bg-accent text-accent-foreground before:absolute before:inset-y-1.5 before:left-0 before:w-0.5 before:rounded-full before:bg-primary'
								: 'text-muted-foreground hover:bg-muted hover:text-foreground',
						)}
					>
						<span class="truncate">{item.name}</span>
						<span class="font-mono text-xs opacity-70">{item.count}</span>
					</button>
				</li>
			{/each}
		</ul>
	</div>

	{#if popularTags.length > 0}
		<div>
			<h2 class="mb-1.5 px-2 text-xs font-medium text-muted-foreground">Tags</h2>
			<div class="flex flex-wrap gap-1">
				{#each popularTags as item (item.tag)}
					<button
						type="button"
						onclick={() => toggleTag(item.tag)}
						aria-pressed={browse.tag === item.tag}
						class={cn(
							'rounded-md px-2 py-1 text-xs transition-colors',
							browse.tag === item.tag
								? 'bg-accent text-accent-foreground'
								: 'text-muted-foreground hover:bg-muted hover:text-foreground',
						)}
					>
						{item.tag}
					</button>
				{/each}
			</div>
		</div>
	{/if}

	<div>
		<h2 class="mb-1.5 px-2 text-xs font-medium text-muted-foreground">Sort</h2>
		<div class="flex flex-wrap gap-1">
			{#each SORTS as sort (sort.id)}
				<button
					type="button"
					onclick={() => patch({ sort: sort.id })}
					aria-pressed={browse.sort === sort.id}
					class={cn(
						'whitespace-nowrap rounded-md px-2 py-1 text-xs transition-colors',
						browse.sort === sort.id ? 'bg-accent text-accent-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
					)}
				>
					{sort.label}
				</button>
			{/each}
		</div>
	</div>
	</div>
</div>
