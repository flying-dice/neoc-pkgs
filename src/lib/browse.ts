/**
 * The storefront's list rules, with no browser or store in them: which packages a Browse query keeps, and in what
 * order. `$lib/stores/catalog.svelte` supplies the live GitHub facts of the native modules; a source Luau package
 * has none (no live read), so it counts no stars and has no push date and sorts after the natives on those two.
 */

import { curatedCatalog, isLuau, type AnyCategoryId, type CatalogEntry } from './data/catalogue.ts'
import type { PackageEntry } from './data/packages.ts'
import type { SortId } from './routing.ts'

/** what the native modules' live reads say; absent facts count as none */
export interface LiveFacts {
	stars(entry: PackageEntry): number
	pushed(entry: PackageEntry): string
}

/** the entries inside one category and carrying one tag (either filter may be off) */
export function filterCatalog(entries: readonly CatalogEntry[], filter: { category: AnyCategoryId | 'all'; tag: string | null }): CatalogEntry[] {
	return entries.filter((entry) => (filter.category === 'all' || entry.category === filter.category) && (!filter.tag || entry.tags.includes(filter.tag)))
}

export function sortCatalog(entries: readonly CatalogEntry[], sort: SortId, live: LiveFacts): CatalogEntry[] {
	const out = [...entries]
	const stars = (e: CatalogEntry) => (isLuau(e) ? 0 : live.stars(e))
	const pushed = (e: CatalogEntry) => (isLuau(e) ? '' : live.pushed(e))
	switch (sort) {
		case 'name':
			return out.sort((a, b) => a.name.localeCompare(b.name))
		case 'stars':
			return out.sort((a, b) => stars(b) - stars(a) || a.name.localeCompare(b.name))
		case 'updated':
			return out.sort((a, b) => pushed(b).localeCompare(pushed(a)) || a.name.localeCompare(b.name))
		case 'curated':
		default:
			return curatedCatalog(out)
	}
}
