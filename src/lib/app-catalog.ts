/**
 * Searching and filtering the neocloud apps. Pure: the release facts come in through `view`, so the
 * page, the palette and the tests all ask the same function.
 */

import { APPS, appSearchIndex, type AppEntry } from './data/apps.ts'
import { STATUS_LABELS, STATUS_ORDER, type AppReleaseView, type AppStatus } from './app-releases.ts'
import type { AppsQuery } from './routing.ts'

export interface AppHit {
	app: AppEntry
	view: AppReleaseView
}

/** extra words a status answers to, so "prerelease" finds the previews and "stable" the releases */
const STATUS_WORDS: Record<AppStatus, string> = {
	release: 'release stable installable',
	preview: 'preview prerelease installable',
	source: 'source only',
	planned: 'planned',
	unknown: 'unconfirmed',
}

const words = (query: string) => query.toLowerCase().split(/\s+/).filter(Boolean)

/** how well the name or slug answers the words: 0 starts with the first, 1 contains them all, 2 matched elsewhere (a tag, the summary) */
function rank(app: AppEntry, tokens: string[]): number {
	if (tokens.length === 0) return 0
	const names = [app.name.toLowerCase(), app.slug]
	if (names.some((n) => n.startsWith(tokens[0]!))) return 0
	return names.some((n) => tokens.every((t) => n.includes(t))) ? 1 : 2
}

/** Every app matching the query: a name that answers it first, then installable ones first, then by name. */
export function searchApps(query: Partial<AppsQuery>, view: (app: AppEntry) => AppReleaseView, apps: readonly AppEntry[] = APPS): AppHit[] {
	const tokens = words(query.q ?? '')
	const hits: AppHit[] = []
	for (const app of apps) {
		const resolved = view(app)
		if (query.category && query.category !== 'all' && app.category !== query.category) continue
		if (query.status && query.status !== 'all' && resolved.status !== query.status) continue
		const haystack = appSearchIndex(app, [STATUS_LABELS[resolved.status], STATUS_WORDS[resolved.status]])
		if (tokens.every((token) => haystack.includes(token))) hits.push({ app, view: resolved })
	}
	return hits.sort(
		(a, b) =>
			rank(a.app, tokens) - rank(b.app, tokens) ||
			STATUS_ORDER.indexOf(a.view.status) - STATUS_ORDER.indexOf(b.view.status) || a.app.name.localeCompare(b.app.name),
	)
}

/** whether any filter is narrowing the list, i.e. whether there is something to reset */
export function isFiltered(query: AppsQuery): boolean {
	return query.q.trim() !== '' || query.category !== 'all' || query.status !== 'all'
}
