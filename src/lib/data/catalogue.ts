/**
 * The whole package catalogue: the native modules (`./packages.ts`) and the source Luau packages (`./luau.ts`)
 * behind one search and one route key, while each keeps its own type. Pure; no browser here.
 *
 * `#/p/<key>` is shared, so the key must be unique across both lists (`tests/catalogue.test.ts` checks it);
 * a native library is looked up first.
 */

import { CATEGORIES, PACKAGES, searchIndex, type CategoryId, type PackageEntry } from './packages.ts'
import { LUAU_CATEGORIES, LUAU_PACKAGES, luauCategoryOf, luauSearchIndex, type LuauCategoryId, type LuauEntry } from './luau.ts'

export type CatalogEntry = PackageEntry | LuauEntry
export type AnyCategoryId = CategoryId | LuauCategoryId

/** every category, by function, in one list in alphabetical order of its name (kind plays no part) */
export const ALL_CATEGORIES: { id: AnyCategoryId; name: string; blurb: string }[] = [...CATEGORIES, ...LUAU_CATEGORIES].sort((a, b) => a.name.localeCompare(b.name))

export const isLuau = (entry: CatalogEntry): entry is LuauEntry => entry.kind === 'luau'

export const ALL_ENTRIES: readonly CatalogEntry[] = [...PACKAGES, ...LUAU_PACKAGES]

/** the key a package's page is addressed by: a native library name, or a source package's slug */
export const entryKey = (entry: CatalogEntry): string => (isLuau(entry) ? entry.slug : entry.library)

const BY_KEY = new Map<string, CatalogEntry>()
for (const entry of ALL_ENTRIES) if (!BY_KEY.has(entryKey(entry))) BY_KEY.set(entryKey(entry), entry)

export function findEntry(key: string): CatalogEntry | undefined {
	return BY_KEY.get(key)
}

export function categoryName(id: AnyCategoryId): string | undefined {
	return CATEGORIES.find((c) => c.id === id)?.name ?? LUAU_CATEGORIES.find((c) => c.id === id)?.name
}

export const categoryNameOf = (entry: CatalogEntry): string => (isLuau(entry) ? luauCategoryOf(entry.category).name : (categoryName(entry.category) ?? entry.category))

const haystack = (entry: CatalogEntry): string => (isLuau(entry) ? luauSearchIndex(entry) : searchIndex(entry))

const words = (query: string): string[] => query.toLowerCase().split(/\s+/).filter(Boolean)

/**
 * Does `entry` match one word? A plain word is a substring of its haystack. A word written as a require name,
 * `@rc` or `@serde_json`, matches that alias as written, or a package whose name, library or alias (without the `@`)
 * *starts* with it, so `@rc` finds rc and not everything with "rc" inside a longer word.
 */
function matchesWord(entry: CatalogEntry, word: string): boolean {
	const text = haystack(entry)
	if (!word.startsWith('@') || word.length === 1) return text.includes(word)
	const bare = word.replace(/^@+/, '')
	return text.includes(word) || entryNames(entry).some((name) => name.toLowerCase().replace(/^@/, '').startsWith(bare))
}

/** the packages that match every word of `query` (an empty query matches all), in curated order */
export function matchCatalog(query: string): CatalogEntry[] {
	const tokens = words(query)
	return curatedCatalog(ALL_ENTRIES.filter((entry) => tokens.every((token) => matchesWord(entry, token))))
}

/** the default order, the same for every package: its category's name, then its own name */
export function curatedCatalog(entries: readonly CatalogEntry[]): CatalogEntry[] {
	const label = (e: CatalogEntry) => categoryNameOf(e)
	return [...entries].sort((a, b) => label(a).localeCompare(label(b)) || a.name.localeCompare(b.name))
}

/** every tag in the catalogue with how many packages carry it, most common first */
export function catalogTags(): { tag: string; count: number }[] {
	const counts = new Map<string, number>()
	for (const entry of ALL_ENTRIES) for (const tag of entry.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1)
	return [...counts.entries()].map(([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag))
}

/** names a reader may type for this package, for ranking the exact match first */
export const entryNames = (entry: CatalogEntry): string[] => (isLuau(entry) ? [entry.name, entry.slug, ...entry.aliases] : [entry.name, entry.library])
