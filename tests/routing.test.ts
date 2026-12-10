import { expect, test } from 'bun:test'
import { appHash, appsHash, browseHash, EMPTY_BROWSE, packageHash, parseHash } from '../src/lib/routing'

test('the apps search is query-linkable and round-trips', () => {
	expect(appsHash()).toBe('#/apps')
	expect(appsHash({ q: 'agent notes', category: 'agents', status: 'preview' })).toBe('#/apps?q=agent+notes&cat=agents&status=preview')
	expect(parseHash('#/apps?q=agent+notes&cat=agents&status=preview')).toEqual({
		name: 'apps',
		query: { q: 'agent notes', category: 'agents', status: 'preview' },
	})
	// the same query through %20 reads the same
	expect(parseHash('#/apps?q=agent%20notes')).toMatchObject({ name: 'apps', query: { q: 'agent notes' } })
	const query = { q: 'a&b=c #1', category: 'operations', status: 'source' } as const
	expect(parseHash(appsHash(query))).toEqual({ name: 'apps', query })
})

test('an unknown category or status is no filter, not a filter that matches nothing', () => {
	expect(parseHash('#/apps?cat=nope&status=nope')).toEqual({ name: 'apps', query: { q: '', category: 'all', status: 'all' } })
	expect(parseHash('#/apps?cat=agents&status=planned')).toMatchObject({ query: { category: 'agents', status: 'planned' } })
	expect(parseHash('#/apps/')).toMatchObject({ name: 'apps' })
	expect(parseHash('#/apps?')).toMatchObject({ name: 'apps' })
})

test('each app has its own route, which is not the search', () => {
	expect(appHash('todos')).toBe('#/apps/todos')
	expect(parseHash('#/apps/todos')).toEqual({ name: 'app', slug: 'todos' })
	expect(parseHash('#/apps/todos/')).toEqual({ name: 'app', slug: 'todos' })
	expect(parseHash('#/apps/todos?install')).toEqual({ name: 'app', slug: 'todos' })
	expect(parseHash('#/apps/Todos')).toEqual({ name: 'app', slug: 'todos' })
	// "apps" is also an app slug (Apps Desktop): #/apps/apps is the app, #/apps the search
	expect(parseHash('#/apps/apps')).toEqual({ name: 'app', slug: 'apps' })
	expect(parseHash(appHash('apps'))).toEqual({ name: 'app', slug: 'apps' })
})

test('a malformed escape never throws', () => {
	expect(parseHash('#/apps/%E0%A4%A')).toEqual({ name: 'app', slug: '' })
	expect(parseHash('#/p/%')).toEqual({ name: 'package', library: '' })
})

test('the native routes are unchanged', () => {
	expect(parseHash('')).toEqual({ name: 'home' })
	expect(parseHash('#/')).toEqual({ name: 'home' })
	expect(parseHash('#/nope')).toEqual({ name: 'home' })
	expect(parseHash('#/browse')).toEqual({ name: 'browse', query: EMPTY_BROWSE })
	expect(parseHash('#/browse?q=json&cat=serialization&tag=serde&sort=stars')).toEqual({
		name: 'browse',
		query: { q: 'json', category: 'serialization', tag: 'serde', sort: 'stars' },
	})
	expect(browseHash({ q: 'json', category: 'serialization', tag: 'serde', sort: 'stars' })).toBe('#/browse?q=json&cat=serialization&tag=serde&sort=stars')
	expect(browseHash(EMPTY_BROWSE)).toBe('#/browse')
	expect(parseHash('#/p/serde_json')).toEqual({ name: 'package', library: 'serde_json' })
	expect(parseHash('#/p/serde_json?install')).toEqual({ name: 'package', library: 'serde_json' })
	expect(packageHash('serde_json')).toBe('#/p/serde_json')
	// the apps route does not swallow a native module called "apps"
	expect(parseHash('#/p/apps')).toEqual({ name: 'package', library: 'apps' })
})
