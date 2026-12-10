<script lang="ts">
	import Search from '@lucide/svelte/icons/search'
	import { tick } from 'svelte'
	import StatusBadge from '$lib/components/apps/StatusBadge.svelte'
	import { appView } from '$lib/app-facts'
	import { defaultRow, flatRows, globalSearch, type SearchRow } from '$lib/global-search'
	import { APP_CATEGORIES } from '$lib/data/apps'
	import { ALL_CATEGORIES } from '$lib/data/catalogue'
	import { luauCategoryOf } from '$lib/data/luau'
	import { categoryOf } from '$lib/data/packages'
	import { appsHash, browseHash, EMPTY_BROWSE } from '$lib/routing'
	import { palette } from '$lib/stores/palette.svelte'
	import { router } from '$lib/stores/route.svelte'
	import { cn } from '$lib/utils.js'

	let query = $state('')
	let active = $state(0)
	let inputEl: HTMLInputElement | null = $state(null)
	let dialogEl: HTMLDivElement | null = $state(null)
	/** what had focus before the palette opened, so closing puts it back */
	let opener: HTMLElement | null = null

	const groups = $derived(globalSearch(query, appView))
	const rows = $derived(flatRows(groups))
	const activeRow = $derived(rows[Math.min(active, rows.length - 1)])
	const nothing = $derived(query.trim() !== '' && groups.every((group) => group.total === 0))

	$effect(() => {
		if (palette.open) {
			opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
			query = ''
			active = 0
			void tick().then(() => inputEl?.focus())
		}
	})

	// a new query highlights the best real result, so Enter never lands on an empty "browse all" row
	$effect(() => {
		active = defaultRow(groups, query)
	})

	// keep the highlighted row in view while the arrow keys walk the list
	$effect(() => {
		const row = activeRow
		if (row && palette.open) void tick().then(() => document.getElementById(optionId(row))?.scrollIntoView({ block: 'nearest' }))
	})

	function optionId(row: SearchRow): string {
		return `palette-${row.key.replace(/[^a-z0-9_-]/gi, '-')}`
	}

	function close(restore = true) {
		palette.hide()
		if (restore) void tick().then(() => opener?.focus?.())
	}

	function open(row: SearchRow) {
		router.go(row.href)
		// the hash change moves focus to the new page; do not pull it back to the opener
		close(false)
	}

	function jump(hash: string) {
		router.go(hash)
		close(false)
	}

	const focusables = () =>
		[...(dialogEl?.querySelectorAll<HTMLElement>('input, button, a[href]:not([tabindex="-1"])') ?? [])].filter((el) => !el.hasAttribute('disabled'))

	/** one global handler: the shortcuts that open it, and every key that works inside it */
	function onKeydown(event: KeyboardEvent) {
		const target = event.target as HTMLElement | null
		const typing = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
		if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
			event.preventDefault()
			// closing goes through the same path as Escape, so focus returns to what opened the palette
			if (palette.open) close()
			else palette.show()
			return
		}
		if (!palette.open) {
			if (event.key === '/' && !typing && !event.metaKey && !event.ctrlKey && !event.altKey) {
				event.preventDefault()
				palette.show()
			}
			return
		}
		switch (event.key) {
			case 'Escape':
				event.preventDefault()
				close()
				break
			case 'ArrowDown':
				event.preventDefault()
				active = Math.min(active + 1, Math.max(rows.length - 1, 0))
				break
			case 'ArrowUp':
				event.preventDefault()
				active = Math.max(active - 1, 0)
				break
			case 'Enter':
				// a focused link or button handles its own Enter; the list answers only from the input
				if (target === inputEl && activeRow) {
					event.preventDefault()
					open(activeRow)
				}
				break
			case 'Tab': {
				// the dialog is modal: Tab cycles inside it
				const items = focusables()
				if (items.length === 0) break
				const first = items[0]!
				const last = items[items.length - 1]!
				if (event.shiftKey && document.activeElement === first) {
					event.preventDefault()
					last.focus()
				} else if (!event.shiftKey && document.activeElement === last) {
					event.preventDefault()
					first.focus()
				} else if (!dialogEl?.contains(document.activeElement)) {
					event.preventDefault()
					first.focus()
				}
				break
			}
		}
	}

	const counts = $derived(`${groups[0]!.total} apps and ${groups[1]!.total} packages match`)
</script>

<svelte:window onkeydown={onKeydown} />

{#if palette.open}
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<!-- svelte-ignore a11y_click_events_have_key_events -->
	<!-- The backdrop closes on a click; Escape is handled by the window listener -->
	<div
		class="fixed inset-0 z-50 flex items-start justify-center bg-background/70 p-4 pt-[10vh] backdrop-blur-sm"
		onclick={() => close()}
	>
		<div
			bind:this={dialogEl}
			class="w-full max-w-xl overflow-hidden rounded-xl border border-border bg-popover shadow-2xl"
			onclick={(event) => event.stopPropagation()}
			role="dialog"
			aria-modal="true"
			tabindex="-1"
			aria-label="Search neocloud apps and packages"
		>
			<div class="flex items-center gap-2 border-b border-border px-3">
				<Search class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
				<input
					bind:this={inputEl}
					bind:value={query}
					type="text"
					role="combobox"
					aria-expanded="true"
					aria-controls="palette-results"
					aria-autocomplete="list"
					aria-activedescendant={activeRow ? optionId(activeRow) : undefined}
					aria-label="Search apps and packages"
					autocomplete="off"
					spellcheck="false"
					placeholder="Search apps, packages, tags, crates…"
					class="h-11 w-full border-0 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
				/>
				<kbd class="rounded border border-border px-1.5 py-0.5 text-[0.65rem] text-muted-foreground">esc</kbd>
			</div>

			<p class="sr-only" role="status">{query.trim() ? counts : ''}</p>

			<div id="palette-results" role="listbox" aria-label="Results" class="max-h-[55vh] overflow-y-auto p-1.5">
				{#each groups as group (group.id)}
					<div role="group" aria-labelledby="palette-group-{group.id}" class="pb-1">
						<div id="palette-group-{group.id}" class="flex items-baseline gap-2 px-3 pb-1 pt-2 text-xs font-medium text-muted-foreground">
							<span>{group.label}</span>
							{#if query.trim()}<span class="font-normal">{group.total === 0 ? 'no matches' : `${group.total} ${group.total === 1 ? 'match' : 'matches'}`}</span>{/if}
						</div>
						{#each group.rows as row (row.key)}
							{@const i = rows.indexOf(row)}
							<a
								id={optionId(row)}
								href={row.href}
								role="option"
								aria-selected={i === active}
								tabindex="-1"
								class={cn(
									'flex items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors',
									row.kind === 'all' ? 'text-sm text-muted-foreground' : '',
									i === active ? 'bg-accent text-accent-foreground' : 'hover:bg-muted',
								)}
								onmouseenter={() => (active = i)}
								onclick={(event) => {
									// a plain click follows the link; the palette only needs to get out of the way
									if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return
									event.preventDefault()
									open(row)
								}}
							>
								{#if row.kind === 'app'}
									<span class="text-sm font-medium">{row.app.name}</span>
									<span class="truncate text-xs text-muted-foreground">{row.app.summary}</span>
									<StatusBadge status={row.view.status} class="ml-auto shrink-0" />
								{:else if row.kind === 'module'}
									<span class="font-mono text-sm font-medium">@{row.entry.name}</span>
									<span class="truncate text-xs text-muted-foreground">{row.entry.summary}</span>
									<span class="ml-auto shrink-0 text-[0.7rem] text-muted-foreground">{categoryOf(row.entry.category).name}</span>
								{:else if row.kind === 'luau'}
									<span class="text-sm font-medium">{row.entry.name}</span>
									<span class="truncate text-xs text-muted-foreground">{row.entry.summary}</span>
									<span class="ml-auto shrink-0 text-[0.7rem] text-muted-foreground">{luauCategoryOf(row.entry.category).name}</span>
								{:else}
									<span class="truncate">{row.label}</span>
								{/if}
							</a>
						{/each}
					</div>
				{/each}

				{#if nothing}
					<p class="px-3 pb-3 pt-1 text-center text-sm text-muted-foreground">
						Nothing in either catalogue matches “{query.trim()}”.
					</p>
				{/if}
			</div>

			<div class="space-y-1.5 border-t border-border px-3 py-2">
				<div class="flex flex-wrap items-center gap-1.5">
					<span class="w-16 text-[0.7rem] text-muted-foreground">Apps</span>
					{#each APP_CATEGORIES as category (category.id)}
						<button
							type="button"
							class="rounded-full border border-border px-2 py-0.5 text-[0.7rem] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
							onclick={() => jump(appsHash({ category: category.id }))}
						>
							{category.name}
						</button>
					{/each}
				</div>
				<div class="flex flex-wrap items-center gap-1.5">
					<span class="w-16 text-[0.7rem] text-muted-foreground">Packages</span>
					{#each ALL_CATEGORIES as category (category.id)}
						<button
							type="button"
							class="rounded-full border border-border px-2 py-0.5 text-[0.7rem] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
							onclick={() => jump(browseHash({ ...EMPTY_BROWSE, category: category.id }))}
						>
							{category.name}
						</button>
					{/each}
				</div>
			</div>
		</div>
	</div>
{/if}
