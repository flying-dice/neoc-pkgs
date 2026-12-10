/**
 * The global (palette) search over both catalogues. Results come in two labelled groups, so a reader always
 * knows what a row opens: an app opens its product route (`#/apps/<slug>`); a package, native module or source
 * Luau package, opens its package route (`#/p/<key>`). Each group ends in a row that carries the same query to its
 * own full search.
 * Pure; the release facts come in through `view`.
 */

import { searchApps } from './app-catalog.ts'
import { type AppReleaseView } from './app-releases.ts'
import type { AppEntry } from './data/apps.ts'
import { entryKey, entryNames, isLuau, matchCatalog } from './data/catalogue.ts'
import type { LuauEntry } from './data/luau.ts'
import type { PackageEntry } from './data/packages.ts'
import { appHash, appsHash, browseHash, EMPTY_BROWSE, packageHash } from './routing.ts'

export type SearchRow =
	| { kind: 'app'; key: string; href: string; app: AppEntry; view: AppReleaseView }
	| { kind: 'module'; key: string; href: string; entry: PackageEntry }
	| { kind: 'luau'; key: string; href: string; entry: LuauEntry }
	| { kind: 'all'; key: string; href: string; label: string }

export interface SearchGroup {
	id: 'apps' | 'packages'
	label: string
	rows: SearchRow[]
	/** how many matched in all; the rows show at most `limit` of them */
	total: number
}

export const PER_GROUP = 5

export function globalSearch(query: string, view: (app: AppEntry) => AppReleaseView, limit = PER_GROUP): SearchGroup[] {
	const q = query.trim()
	const apps = searchApps({ q }, view)
	// a name (or require alias) that is the query leads, so the best match is inside the rows shown and Enter can open it;
	// the sort is stable, so equal scores keep the curated order
	const key = bare(q)
	const packages = key ? matchCatalog(q).sort((a, b) => scoreNames(entryNames(a), key) - scoreNames(entryNames(b), key)) : matchCatalog(q)

	const appRows: SearchRow[] = apps.slice(0, limit).map(({ app, view: resolved }) => ({
		kind: 'app',
		key: `app:${app.slug}`,
		href: appHash(app.slug),
		app,
		view: resolved,
	}))
	appRows.push({ kind: 'all', key: 'all:apps', href: appsHash({ q }), label: q ? `All apps matching “${q}”` : 'Browse all neocloud apps' })

	const packageRows: SearchRow[] = packages.slice(0, limit).map(
		(entry): SearchRow =>
			isLuau(entry)
				? { kind: 'luau', key: `luau:${entry.slug}`, href: packageHash(entry.slug), entry }
				: { kind: 'module', key: `module:${entry.library}`, href: packageHash(entry.library), entry },
	)
	packageRows.push({
		kind: 'all',
		key: 'all:packages',
		href: browseHash({ ...EMPTY_BROWSE, q }),
		label: q ? `All packages matching “${q}”` : 'Browse all packages',
	})

	return [
		{ id: 'apps', label: 'neocloud apps', rows: appRows, total: apps.length },
		{ id: 'packages', label: 'Packages', rows: packageRows, total: packages.length },
	]
}

/** every row in reading order, which is the order the arrow keys walk */
export function flatRows(groups: SearchGroup[]): SearchRow[] {
	return groups.flatMap((group) => group.rows)
}

/** lower-cased, a leading @ dropped: it is how a require alias is written, not part of the name being searched */
const bare = (s: string): string => s.toLowerCase().replace(/^@+(?=.)/, '')

/** 0 is the name itself, 1 starts with the query, 2 contains it, 3 matched some other way (a tag, the summary); `q` is already `bare` */
function scoreNames(names: string[], q: string): number {
	const lowered = names.map(bare)
	if (lowered.includes(q)) return 0
	if (lowered.some((n) => n.startsWith(q))) return 1
	return lowered.some((n) => n.includes(q)) ? 2 : 3
}

function nameScore(row: SearchRow, q: string): number {
	return scoreNames(row.kind === 'app' ? [row.app.name, row.app.slug] : row.kind === 'all' ? [] : entryNames(row.entry), q)
}

/**
 * The row Enter should open: the best real result, never a "browse all" row while a real result exists.
 * A name that equals or starts with the query beats a looser match in the other group; ties go to the group
 * listed first (apps). With no real result at all the first row, a full search, is all there is.
 */
export function defaultRow(groups: SearchGroup[], query: string): number {
	const q = bare(query.trim())
	const rows = flatRows(groups)
	let best = -1
	let bestScore = Infinity
	rows.forEach((row, i) => {
		if (row.kind === 'all') return
		const score = q ? nameScore(row, q) : 0
		if (score < bestScore) {
			best = i
			bestScore = score
		}
	})
	return best >= 0 ? best : 0
}
