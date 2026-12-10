import { describe, expect, test } from 'bun:test'
import { filterCatalog, sortCatalog, type LiveFacts } from '../src/lib/browse'
import { ALL_CATEGORIES, ALL_ENTRIES, categoryNameOf, catalogTags, curatedCatalog, entryKey, findEntry, isLuau, matchCatalog, type CatalogEntry } from '../src/lib/data/catalogue'
import { findLuau, hasRuntime, LUAU_CATEGORIES, LUAU_PACKAGES, luauCommitUrl, luauReleaseUrl, luauSearchIndex, luauRepoUrl, RUNTIMES, type LuauEntry } from '../src/lib/data/luau'
import { CATEGORIES, PACKAGES } from '../src/lib/data/packages'
import { defaultRow, flatRows, globalSearch } from '../src/lib/global-search'
import { resolveApp } from '../src/lib/app-releases'
import { appHash, appsHash, browseHash, EMPTY_BROWSE, packageHash, parseHash } from '../src/lib/routing'

const view = (app: Parameters<typeof resolveApp>[0]) => resolveApp(app, undefined)
const luau = (slug: string): LuauEntry => findLuau(slug)!
const keys = (entries: CatalogEntry[]) => entries.map(entryKey)

describe('the source Luau entries', () => {
	test('four curated entries, each with its own route key that no native module shares', () => {
		expect(LUAU_PACKAGES.map((p) => p.slug)).toEqual(['archivist', 'lute-dotenv', 'lynx', 'flipbook-batteries', 'rc'])
		const all = ALL_ENTRIES.map(entryKey)
		expect(new Set(all).size).toBe(all.length)
		for (const p of LUAU_PACKAGES) {
			expect(p.slug).toMatch(/^[a-z0-9][a-z0-9-]*$/)
			expect(PACKAGES.some((n) => n.library === p.slug || n.repo === p.slug)).toBe(false)
			expect(findEntry(p.slug)).toBe(p)
		}
		// a native library is still found by its own key
		expect(findEntry('serde_json')).toBe(PACKAGES.find((p) => p.library === 'serde_json')!)
		expect(findEntry('nope')).toBeUndefined()
	})

	test('they carry no native facts: no ABI, targets, library, release archives or health', () => {
		for (const p of LUAU_PACKAGES) {
			expect(p.kind).toBe('luau')
			for (const field of ['library', 'repo', 'targets', 'neoc', 'releasedVersion', 'upstream', 'api', 'example']) expect(field in p).toBe(false)
			expect(isLuau(p)).toBe(true)
		}
		for (const p of PACKAGES) expect(isLuau(p)).toBe(false)
	})

	test('every entry names only runtimes its upstream documents, and links its real sources', () => {
		const claimed = Object.fromEntries(LUAU_PACKAGES.map((p) => [p.slug, p.runtimes.map((r) => r.id).sort()]))
		expect(claimed).toEqual({ archivist: ['lute', 'roblox'], 'lute-dotenv': ['lute'], lynx: ['lune', 'lute'], 'flipbook-batteries': ['lute'], rc: ['lute', 'neoc'] })
		for (const p of LUAU_PACKAGES) {
			for (const r of p.runtimes) expect(RUNTIMES[r.id]).toBeDefined()
			expect(luauRepoUrl(p)).toBe(`https://github.com/${p.source.owner}/${p.source.repo}`)
			expect(p.install.docsUrl).toMatch(/^https:\/\//)
			expect(p.install.steps.length).toBeGreaterThan(0)
			expect(p.source.ref).toBe('main')
			expect(p.license).toBe('MIT')
			expect(LUAU_CATEGORIES.some((c) => c.id === p.category)).toBe(true)
			// the versions are tags, or none: nothing invented
			expect(p.version === null || /^v\d+\.\d+\.\d+$/.test(p.version)).toBe(true)
			expect(luauReleaseUrl(p)).toBe(p.version ? `${luauRepoUrl(p)}/releases/tag/${p.version}` : null)
			// every pinned `rev` in a step is the entry's own version
			for (const step of p.install.steps) for (const [, rev] of step.code.matchAll(/rev = "([^"]+)"/g)) expect(rev).toBe(p.version ?? p.commit)
		}
	})

	test('the install instructions are the documented ones, each citing its own source, with no universal command', () => {
		const archivist = luau('archivist')
		expect(archivist.version).toBe('v0.3.1')
		expect(archivist.install.docsUrl).toBe('https://github.com/flipbook-labs/archivist#install')
		const archivistCode = archivist.install.steps.map((s) => s.code).join('\n')
		expect(archivistCode).toContain('lute pkg install --vendor')
		// the alias is shown nested under luau.aliases, in a file the reader merges into rather than overwrites
		expect(archivist.install.steps.at(-1)!.code).toBe('return {\n\tluau = {\n\t\taliases = {\n\t\t\tlpm = "./.lpm",\n\t\t},\n\t},\n}')
		expect(archivist.install.steps.at(-1)!.title).toMatch(/merge it into an existing file; do not overwrite/)
		expect(archivist.install.requireLine).toBe('local Archivist = require("@lpm/archivist@v0.3.1")')
		expect(archivist.install.requirements.join(' ')).toContain('1.0.1-nightly.20261117')

		const dotenv = luau('lute-dotenv')
		expect(dotenv.version).toBe('v0.1.2')
		// the upstream's loom.config.luau recipe fails on current Lute, so the shown install is the one that was run
		expect(dotenv.install.docsUrl).toBe('https://github.com/erlcx/lute-dotenv#install')
		expect(dotenv.install.sourceUrl).toBe('https://github.com/erlcx/lute-dotenv/tree/v0.1.2')
		expect(dotenv.install.note).toMatch(/loom\.config\.luau[\s\S]*pkg\.luau/)
		expect(dotenv.install.steps.map((s) => s.code)).toEqual(['git clone --depth 1 --branch v0.1.2 https://github.com/erlcx/lute-dotenv.git lute-dotenv'])
		expect(dotenv.install.steps.every((s) => s.origin === 'checked')).toBe(true)
		expect(dotenv.install.requireLine).toBe('local dotenv = require("./lute-dotenv/src")')
		expect(dotenv.examples[0]!.code).toContain('require("./lute-dotenv/src")')
		expect(dotenv.examples[0]!.code).not.toContain('@dotenv"')
		expect(dotenv.verified?.what).toContain('CATALOGUE_OK')
		expect(JSON.stringify(dotenv.install)).not.toContain('loom.config.luau"') // no step recommends it

		const lynx = luau('lynx')
		expect(lynx.version).toBeNull() // no stable release upstream
		expect(lynx.install.docsUrl).toBe('https://lynx.luau.page/getting-started/#installation')
		expect(lynx.install.steps[0]!.code).toBe('git submodule add https://github.com/Nicell/lynx.git lynx')
		expect(lynx.install.steps[1]!.code).toContain('"lynx": "./lynx/src"') // .luaurc, as documented
		expect(lynx.install.steps[2]!.code).toContain('lynx = "./lynx/src"') // .config.luau under luau.aliases, an alternative
		expect(lynx.install.steps[2]!.code).toContain('luau = {')
		expect(lynx.install.steps[2]!.title).toMatch(/alternative and not both/)
		expect(lynx.install.requireLine).toBe('local Lynx = require("@lynx/lynx")')
		expect(lynx.verified?.what).toContain('a35d21b')

		const batteries = luau('flipbook-batteries')
		expect(batteries.version).toBe('v0.14.0')
		expect(batteries.name).toBe('FlipbookBatteries')
		expect(batteries.install.docsUrl).toBe('https://github.com/flipbook-labs/flipbook-batteries#install')
		expect(batteries.install.steps[0]!.code).toContain('rev = "v0.14.0"')
		expect(batteries.install.steps[1]!.code).toBe('lute pkg install --vendor')
		expect(batteries.install.steps[2]!.code).toContain('aliases = {')
		expect(batteries.install.requireLine).toBe('local FlipbookBatteries = require("@lpm/flipbook-batteries@v0.14.0")')
		expect(batteries.install.requirements.join(' ')).toContain('1.0.1-nightly.20261117')
		expect(batteries.runtimes.map((r) => r.id)).toEqual(['lute'])
		expect(batteries.notes.join(' ')).toMatch(/not a standalone program/)

		const rc = luau('rc')
		const SHA = '7c95ac434aea60690c2df17f87e2737b513eba48'
		expect(rc.name).toBe('rc')
		expect(rc.category).toBe('config') // an existing category: no new grouping
		expect(rc.version).toBeNull() // the README's future v0.1.0 is not a release
		expect(rc.commit).toBe(SHA)
		expect(luauReleaseUrl(rc)).toBeNull()
		expect(luauCommitUrl(rc)).toBe(`https://github.com/flying-dice/neoc-rc/commit/${SHA}`)
		expect(rc.license).toBe('MIT')
		expect(rc.source).toEqual({ owner: 'flying-dice', repo: 'neoc-rc', ref: 'main' })
		expect(rc.runtimes.map((r) => r.id)).toEqual(['lute', 'neoc'])
		// the pinned source archive, run as written; the upstream's Loom recipe is only linked, and there is no version label
		const rcCode = rc.install.steps.map((s) => s.code).join('\n')
		expect(rc.install.steps.map((s) => s.code)).toEqual([
			`curl -fsSL https://codeload.github.com/flying-dice/neoc-rc/tar.gz/${SHA} -o rc.tar.gz`,
			'mkdir -p vendor/rc\ntar -xf rc.tar.gz --strip-components=1 -C vendor/rc',
			'{ "aliases": { "rc": "./vendor/rc" } }',
			'lute run main.luau\nneoc run --allow @lute/fs,@lute/process,@lute/system main.luau',
		])
		expect(rc.install.steps.map((s) => s.origin)).toEqual(['checked', 'checked', 'checked', 'upstream'])
		expect(rc.install.steps[2]!.title).toMatch(/do not replace the file/)
		expect(rcCode).not.toContain('v0.1.0')
		expect(rcCode).not.toContain('loom.config.luau')
		expect(rc.install.docsUrl).toBe(`https://github.com/flying-dice/neoc-rc/blob/${SHA}/README.md#installing`)
		expect(rc.install.sourceUrl).toBe(`https://github.com/flying-dice/neoc-rc/tree/${SHA}`)
		expect(rc.install.note).toMatch(/Loom/)
		expect(rc.install.note).toMatch(/pkg\.luau/)
		expect(rc.install.requireLine).toBe('local rc = require("@rc")')
		// the recorded run is the Windows one, stated as such; the WSL runs are a plain note
		expect(rc.verified).toMatchObject({ platform: 'Windows' })
		expect(rc.verified!.runtime).toContain('neoc v0.3.2')
		expect(rc.verified!.what).toMatch(/9000/)
		expect(rc.notes.join(' ')).toMatch(/WSL with neoc v0\.3\.3/)
		expect(rc.install.optional?.url).toContain(`/${SHA}/README.md#rcsimd-on-neoc`) // @rc/simd is linked, not copied
		expect(rcCode).not.toContain('simd_json.so')

		// the archived Lutest is not shipped
		expect(findLuau('lutest')).toBeUndefined()
		expect(JSON.stringify(LUAU_PACKAGES)).not.toMatch(/lutest/i)

		// different generations of Lute's package config: the commands are not one shared string
		expect(new Set(LUAU_PACKAGES.map((p) => p.install.steps.map((s) => s.code).join('\n'))).size).toBe(5)
		expect(LUAU_PACKAGES.filter((p) => p.install.steps.some((s) => s.code === 'lute pkg install --vendor')).length).toBe(2)
	})
})

describe('search', () => {
	test('plain "rc" finds rc, by its real metadata only: no synthetic search text', () => {
		expect(keys(matchCatalog('rc'))).toContain('rc')
		expect(luauSearchIndex(luau('rc'))).not.toContain('luau source')
		// "luau source" used to be in every source entry's index, which made them all match the word "rc" through "source"
		expect(keys(matchCatalog('rc'))).not.toContain('lynx')
		expect(keys(matchCatalog('rc'))).not.toContain('lute-dotenv')
		expect(keys(matchCatalog('luau source'))).toEqual([])
	})

	test('"Lute" finds the Lute packages and never a native module', () => {
		const hits = matchCatalog('Lute')
		expect(keys(hits).sort()).toEqual(['archivist', 'flipbook-batteries', 'lute-dotenv', 'lynx', 'rc'])
		expect(hits.every(isLuau)).toBe(true)
		expect(keys(matchCatalog('lute roblox')).sort()).toEqual(['archivist'])
	})

	test('concrete names and require aliases find the package, with or without the @', () => {
		const find = (q: string) => keys(matchCatalog(q))
		expect(find('archivist')).toEqual(['archivist'])
		expect(find('@lpm/archivist')).toEqual(['archivist'])
		expect(find('dotenv')).toEqual(['lute-dotenv'])
		expect(find('@dotenv')).toEqual(['lute-dotenv'])
		expect(find('lute-dotenv')).toEqual(['lute-dotenv'])
		expect(find('@lynx/lynx')).toEqual(['lynx'])
		expect(find('neoc-rc')).toEqual(['rc'])
		expect(find('@rc')).toEqual(['rc'])
		expect(find('@rc/simd')).toEqual(['rc'])
		expect(find('flipbook-batteries')).toEqual(['flipbook-batteries'])
		expect(find('@lpm/flipbook-batteries')).toEqual(['flipbook-batteries'])
		expect(find('batteries')).toEqual(['flipbook-batteries'])
		expect(find('lutest')).toEqual([]) // the archived package is not in the catalogue
		expect(find('erlcx')).toEqual(['lute-dotenv'])
		expect(find('web routing')).toEqual(['lynx'])
	})

	test('native search is unchanged, and now also accepts a leading @', () => {
		expect(keys(matchCatalog('serde_json'))).toEqual(['serde_json'])
		expect(keys(matchCatalog('@serde_json'))).toEqual(['serde_json'])
		expect(keys(matchCatalog('postgres')).every((k) => !LUAU_PACKAGES.some((p) => p.slug === k))).toBe(true)
		expect(matchCatalog('')).toHaveLength(PACKAGES.length + LUAU_PACKAGES.length)
		expect(matchCatalog('qqqzzz')).toEqual([])
	})

	test('the default order ignores kind: category name, then package name, for all 23', () => {
		const all = matchCatalog('')
		expect(all).toHaveLength(23)
		const label = (e: CatalogEntry) => `${categoryNameOf(e)}|${e.name}`
		expect(all.map(label)).toEqual([...all.map(label)].sort((a, b) => a.split('|')[0]!.localeCompare(b.split('|')[0]!) || a.split('|')[1]!.localeCompare(b.split('|')[1]!)))
		// the two kinds are interleaved, not concatenated: Configuration (a source category) sits between Agents and Containers
		const names = all.map((e) => categoryNameOf(e))
		expect(names.indexOf('Configuration')).toBeGreaterThan(names.indexOf('Agents'))
		expect(names.indexOf('Configuration')).toBeLessThan(names.indexOf('Containers'))
		const firstLuau = all.findIndex(isLuau)
		expect(all.slice(firstLuau).some((e) => !isLuau(e))).toBe(true)
		expect(keys(curatedCatalog([...all].reverse()))).toEqual(keys(all))
		expect(keys(curatedCatalog(LUAU_PACKAGES))).toEqual(['lute-dotenv', 'rc', 'archivist', 'flipbook-batteries', 'lynx'])
	})
})

describe('one list: category, tag and sort', () => {
	test('there is a single mixed list of 23 and a single category list, by function', () => {
		expect(ALL_ENTRIES).toHaveLength(23)
		expect(matchCatalog('')).toHaveLength(23)
		// one alphabetical list by name, whichever kind a category came from
		expect(ALL_CATEGORIES.map((c) => c.name)).toEqual(['Agents', 'Configuration', 'Containers', 'Data & format', 'Databases', 'Logging', 'Networking & cloud', 'System & process', 'Utilities', 'Web'])
		// every package is in exactly one of them
		for (const entry of ALL_ENTRIES) expect(ALL_CATEGORIES.filter((c) => c.id === entry.category)).toHaveLength(1)
		// runtimes stay searchable metadata, not a way to browse
		expect(keys(matchCatalog('lute web'))).toEqual(['lynx'])
		expect(LUAU_PACKAGES.every((p) => hasRuntime(p, 'lute'))).toBe(true)
		expect(hasRuntime(luau('lynx'), 'roblox')).toBe(false) // not claimed upstream, so not claimed here
	})

	test('category and tag filters work across both kinds', () => {
		const all = matchCatalog('')
		expect(keys(filterCatalog(all, { category: 'logging', tag: null }))).toEqual(['archivist'])
		expect(keys(filterCatalog(all, { category: 'web', tag: null }))).toEqual(['lynx'])
		expect(filterCatalog(all, { category: 'serialization', tag: null }).every((e) => !isLuau(e))).toBe(true)
		expect(filterCatalog(all, { category: 'serialization', tag: null }).length).toBe(PACKAGES.filter((p) => p.category === 'serialization').length)
		expect(keys(filterCatalog(all, { category: 'all', tag: 'middleware' }))).toEqual(['lynx'])
		expect(keys(filterCatalog(all, { category: 'logging', tag: 'middleware' }))).toEqual([])
		expect(filterCatalog(all, { category: 'all', tag: null })).toEqual(all)
		expect(CATEGORIES.length).toBe(6) // the native categories are untouched
		expect(catalogTags().map((t) => t.tag)).toContain('dotenv')
		expect(catalogTags().map((t) => t.tag)).toContain('json')
		expect(catalogTags().length).toBe(new Set([...PACKAGES, ...LUAU_PACKAGES].flatMap((e) => e.tags)).size)
	})

	test('sorting keeps the natives ordered by live facts and puts the source packages after them where they have none', () => {
		const live: LiveFacts = { stars: (p) => (p.library === 'hyper' ? 50 : p.library === 'serde_json' ? 10 : 0), pushed: (p) => (p.library === 'toml' ? '2026-12-01' : p.library === 'hyper' ? '2026-12-09' : '') }
		const all = matchCatalog('')
		const byStars = keys(sortCatalog(all, 'stars', live))
		expect(byStars.slice(0, 2)).toEqual(['hyper', 'serde_json'])
		expect(byStars.indexOf('archivist')).toBeGreaterThan(byStars.indexOf('serde_json'))
		const byPush = keys(sortCatalog(all, 'updated', live))
		expect(byPush.slice(0, 2)).toEqual(['hyper', 'toml'])
		const byName = sortCatalog(all, 'name', live).map((e) => e.name.toLowerCase())
		expect(byName).toEqual([...byName].sort((a, b) => a.localeCompare(b)))
		expect(keys(sortCatalog([...all].reverse(), 'curated', live))).toEqual(keys(all))
	})
})

describe('routes', () => {
	test('browse has no scope: the query round-trips, and an old scope link shows the same unified list with its filters', () => {
		const query = { q: 'log', category: 'logging', tag: 'sinks', sort: 'name' } as const
		expect(parseHash(browseHash(query))).toEqual({ name: 'browse', query })
		expect(browseHash(EMPTY_BROWSE)).toBe('#/browse')
		expect('scope' in EMPTY_BROWSE).toBe(false)
		// old bookmarks: the scope is ignored (whatever it says), q, cat, tag and sort stay, and it is never written back
		for (const scope of ['luau', 'lute', 'native', 'all', 'nope', '']) {
			expect(parseHash(`#/browse?scope=${scope}`)).toEqual({ name: 'browse', query: EMPTY_BROWSE })
			expect(parseHash(`#/browse?scope=${scope}&q=log&cat=logging&tag=sinks&sort=name`)).toEqual({ name: 'browse', query })
			expect(parseHash(`#/browse?q=log&scope=${scope}&cat=logging&tag=sinks&sort=name`)).toEqual({ name: 'browse', query })
		}
		const old = parseHash('#/browse?scope=lute&q=lynx')
		expect(old.name === 'browse' && browseHash(old.query)).toBe('#/browse?q=lynx')
		// and the unified result is the same list whichever scope the link carried
		const shown = (hash: string) => {
			const route = parseHash(hash)
			return route.name === 'browse' ? keys(matchCatalog(route.query.q)) : []
		}
		expect(shown('#/browse?scope=luau')).toEqual(shown('#/browse'))
		expect(shown('#/browse?scope=native')).toHaveLength(23)
		expect(shown('#/browse?scope=lute&q=lynx')).toEqual(['lynx'])
	})

	test('a source package is addressed like a native one, #/p/<slug>, and the other routes are unchanged', () => {
		expect(packageHash('lute-dotenv')).toBe('#/p/lute-dotenv')
		expect(parseHash('#/p/lute-dotenv')).toEqual({ name: 'package', library: 'lute-dotenv' })
		expect(parseHash('#/p/archivist?install')).toEqual({ name: 'package', library: 'archivist' })
		expect(parseHash('#/apps/todos')).toEqual({ name: 'app', slug: 'todos' })
		expect(parseHash('#/apps?q=x')).toMatchObject({ name: 'apps' })
		expect(appHash('todos')).toBe('#/apps/todos')
		expect(appsHash()).toBe('#/apps')
	})
})

describe('global search', () => {
	const open = (q: string, limit?: number) => {
		const groups = globalSearch(q, view, limit)
		return flatRows(groups)[defaultRow(groups, q)]!
	}

	test('source packages are in the shared search, in the one packages group, as ordinary results', () => {
		const [apps, packages] = globalSearch('lute', view)
		expect(apps!.id).toBe('apps')
		expect(packages!.id).toBe('packages')
		expect(packages!.total).toBe(5)
		const rows = packages!.rows.filter((r) => r.kind !== 'all')
		expect(rows.map((r) => r.kind)).toEqual(['luau', 'luau', 'luau', 'luau', 'luau'])
		for (const row of rows) if (row.kind === 'luau') expect(row.href).toBe(`#/p/${row.entry.slug}`)
		expect(packages!.rows.at(-1)).toMatchObject({ kind: 'all', href: '#/browse?q=lute' })
	})

	test('Enter opens the actual match, including source aliases and the @ form', () => {
		expect(open('archivist')).toMatchObject({ kind: 'luau', href: '#/p/archivist' })
		expect(open('@lpm/archivist')).toMatchObject({ kind: 'luau', href: '#/p/archivist' })
		expect(open('dotenv')).toMatchObject({ kind: 'luau', href: '#/p/lute-dotenv' })
		expect(open('@dotenv')).toMatchObject({ kind: 'luau', href: '#/p/lute-dotenv' })
		expect(open('@lynx/lynx')).toMatchObject({ kind: 'luau', href: '#/p/lynx' })
		expect(open('lynx')).toMatchObject({ kind: 'luau', href: '#/p/lynx' })
		expect(open('rc')).toMatchObject({ kind: 'luau', href: '#/p/rc' })
		expect(open('@rc')).toMatchObject({ kind: 'luau', href: '#/p/rc' })
		expect(open('neoc-rc')).toMatchObject({ kind: 'luau', href: '#/p/rc' })
		expect(open('batteries')).toMatchObject({ kind: 'luau', href: '#/p/flipbook-batteries' })
		expect(open('@lpm/flipbook-batteries')).toMatchObject({ kind: 'luau', href: '#/p/flipbook-batteries' })
		expect(open('lute')).toMatchObject({ kind: 'luau' })
		// the match is among the rows even when only one row is shown
		expect(open('dotenv', 1)).toMatchObject({ kind: 'luau', href: '#/p/lute-dotenv' })
		// native results are as they were
		expect(open('serde_json')).toMatchObject({ kind: 'module', href: '#/p/serde_json' })
		expect(open('@serde_json')).toMatchObject({ kind: 'module', href: '#/p/serde_json' })
		expect(open('hyper')).toMatchObject({ kind: 'module', href: '#/p/hyper' })
		expect(open('notebooks')).toMatchObject({ kind: 'app', href: '#/apps/notebooks' })
		expect(open('qqqzzz')).toMatchObject({ kind: 'all', href: '#/apps?q=qqqzzz' })
	})

	test('an exact name leads the rows, so it is shown even when the group is cut to its limit', () => {
		const [, packages] = globalSearch('flipbook-batteries', view, 1)
		expect(packages!.rows[0]).toMatchObject({ kind: 'luau', href: '#/p/flipbook-batteries' })
		const first = (q: string) => globalSearch(q, view, 1)[1]!.rows[0]!
		expect(first('keyring')).toMatchObject({ kind: 'module', href: '#/p/keyring' })
	})
})
