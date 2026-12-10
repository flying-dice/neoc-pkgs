/**
 * The hash router's state. The grammar (parsing and writing every hash) is `$lib/routing`, which has no browser
 * in it; this file only holds the current route and listens for changes.
 */

import {
	appsHash,
	browseHash,
	EMPTY_APPS,
	EMPTY_BROWSE,
	parseHash,
	type AppsQuery,
	type BrowseQuery,
	type Route,
	type SortId,
} from '$lib/routing'

export type { AppsQuery, BrowseQuery, Route, SortId }
export { appsHash, browseHash }

export const SORTS: { id: SortId; label: string }[] = [
	{ id: 'curated', label: 'Curated' },
	{ id: 'stars', label: 'Stars' },
	{ id: 'updated', label: 'Recently pushed' },
	{ id: 'name', label: 'A–Z' },
]

let route = $state<Route>(parseHash(window.location.hash))

if (typeof window !== 'undefined') {
	window.addEventListener('hashchange', () => {
		const next = parseHash(window.location.hash)
		route = next
		// a new view starts at the top
		window.scrollTo({ top: 0 })
	})
}

/** Replace the current query without adding a history entry per keystroke. */
function replaceHash(next: string) {
	if (window.location.hash === next) return
	history.replaceState(null, '', next)
	route = parseHash(next)
}

export const router = {
	get current(): Route {
		return route
	},
	get browse(): BrowseQuery {
		return route.name === 'browse' ? route.query : EMPTY_BROWSE
	},
	get apps(): AppsQuery {
		return route.name === 'apps' ? route.query : EMPTY_APPS
	},
	go(hash: string) {
		window.location.hash = hash
	},
	setBrowse(query: BrowseQuery) {
		replaceHash(browseHash(query))
	},
	patchBrowse(patch: Partial<BrowseQuery>) {
		replaceHash(browseHash({ ...router.browse, ...patch }))
	},
	patchApps(patch: Partial<AppsQuery>) {
		replaceHash(appsHash({ ...router.apps, ...patch }))
	},
}
