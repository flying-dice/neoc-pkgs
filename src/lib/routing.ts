/**
 * The hash router's grammar, with no browser in it: parsing a hash into a route, and writing every hash the
 * site links to. `$lib/stores/route.svelte` holds the state; everything here is a pure function.
 *
 *   #/                                  the landing page
 *   #/browse?q=&cat=&tag=&sort=         packages (a legacy `scope=` is ignored: there is one list)
 *   #/p/<key>                           one package: a native module's library name or a source package's slug
 *   #/apps?q=&cat=&status=              neocloud apps
 *   #/apps/<slug>                       one neocloud app
 */

import { APP_CATEGORIES, type AppCategoryId } from './data/apps.ts'
import type { AnyCategoryId } from './data/catalogue.ts'
import { STATUS_ORDER, type AppStatus } from './app-releases.ts'

export type SortId = 'curated' | 'name' | 'stars' | 'updated'

export interface BrowseQuery {
	q: string
	category: AnyCategoryId | 'all'
	tag: string | null
	sort: SortId
}

export interface AppsQuery {
	q: string
	category: AppCategoryId | 'all'
	status: AppStatus | 'all'
}

export type Route =
	| { name: 'home' }
	| { name: 'browse'; query: BrowseQuery }
	| { name: 'package'; library: string }
	| { name: 'apps'; query: AppsQuery }
	| { name: 'app'; slug: string }

export const EMPTY_BROWSE: BrowseQuery = { q: '', category: 'all', tag: null, sort: 'curated' }
export const EMPTY_APPS: AppsQuery = { q: '', category: 'all', status: 'all' }

/** decodeURIComponent that answers "" for a malformed escape instead of throwing */
function decode(part: string): string {
	try {
		return decodeURIComponent(part)
	} catch {
		return ''
	}
}

export function parseHash(hash: string): Route {
	const clean = hash.replace(/^#/, '')
	const [path = '', search = ''] = clean.split('?')
	const parts = path.split('/').filter(Boolean)
	const params = new URLSearchParams(search)

	if (parts[0] === 'browse') {
		const category = params.get('cat')
		return {
			name: 'browse',
			query: {
				q: params.get('q') ?? '',
				category: (category as AnyCategoryId | null) ?? 'all',
				tag: params.get('tag'),
				sort: (params.get('sort') as SortId | null) ?? 'curated',
			},
		}
	}
	if (parts[0] === 'p' && parts[1]) return { name: 'package', library: decode(parts[1]) }
	if (parts[0] === 'apps') {
		if (parts[1]) return { name: 'app', slug: decode(parts[1]).toLowerCase() }
		const category = params.get('cat')
		const status = params.get('status')
		return {
			name: 'apps',
			query: {
				q: params.get('q') ?? '',
				// an unknown value is no filter, rather than a filter that matches nothing
				category: APP_CATEGORIES.some((c) => c.id === category) ? (category as AppCategoryId) : 'all',
				status: STATUS_ORDER.some((s) => s === status) ? (status as AppStatus) : 'all',
			},
		}
	}
	return { name: 'home' }
}

/** The hash for a browse query; the one place its query string is written. */
export function browseHash(query: BrowseQuery): string {
	const params = new URLSearchParams()
	if (query.q) params.set('q', query.q)
	if (query.category !== 'all') params.set('cat', query.category)
	if (query.tag) params.set('tag', query.tag)
	if (query.sort !== 'curated') params.set('sort', query.sort)
	const search = params.toString()
	return `#/browse${search ? `?${search}` : ''}`
}

/** The hash for the apps search; the one place its query string is written. */
export function appsHash(query: Partial<AppsQuery> = {}): string {
	const params = new URLSearchParams()
	if (query.q) params.set('q', query.q)
	if (query.category && query.category !== 'all') params.set('cat', query.category)
	if (query.status && query.status !== 'all') params.set('status', query.status)
	const search = params.toString()
	return `#/apps${search ? `?${search}` : ''}`
}

/** The product page of one app. */
export function appHash(slug: string): string {
	return `#/apps/${encodeURIComponent(slug)}`
}

/** One package's page: a native module by library name, a source Luau package by slug. */
export function packageHash(key: string): string {
	return `#/p/${encodeURIComponent(key)}`
}
