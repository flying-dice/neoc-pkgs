import { describe, expect, test } from 'bun:test'
import { existsSync, readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import path from 'node:path'
import { isFiltered, searchApps } from '../src/lib/app-catalog'
import { defaultRow, flatRows, globalSearch } from '../src/lib/global-search'
import { resolveApp, STATUS_ORDER, type AppReleaseView } from '../src/lib/app-releases'
import {
	APP_CATEGORIES,
	APPS,
	appRepoUrl,
	assetPattern,
	DESIGN_COMMIT,
	findApp,
	previewSourceUrl,
	previewUrl,
	type AppEntry,
} from '../src/lib/data/apps'
import { LUAU_PACKAGES } from '../src/lib/data/luau'
import { PACKAGES } from '../src/lib/data/packages'

const ROOT = path.join(import.meta.dirname, '..')

// release facts as the real inventory read on 10 December 2026
const RELEASES: Record<string, { tag: string; pre: boolean } | undefined> = {
	todos: { tag: 'v0.1.1', pre: false },
	notes: { tag: 'v1.6.1', pre: false },
	calculator: { tag: 'v1.2.0', pre: false },
	apps: { tag: 'v1.11.1', pre: false },
	agents: { tag: 'v0.1.0-preview.1', pre: true },
	containers: { tag: 'v0.1.0-recipe-preview.1', pre: true },
	dns: { tag: 'v0.1.0-preview.1', pre: true },
	keychain: { tag: 'v0.1.0-preview.1', pre: true },
	notebooks: { tag: 'v0.1.0-rc.2', pre: true },
	projects: { tag: 'v0.1.0-rc.1', pre: true },
	skills: { tag: 'v0.1.0-rc.1', pre: true },
	telemetry: { tag: 'v0.1.0-logs-preview.1', pre: true },
}
const view = (app: AppEntry): AppReleaseView => {
	const r = RELEASES[app.slug]
	return resolveApp(app, {
		checkedAt: '2026-12-10T00:00:00.000Z',
		facts: { release: r ? { tag: r.tag, version: r.tag.slice(1), prerelease: r.pre, size: 100, publishedAt: null } : null, newerPreview: null },
	})
}
const unchecked = (app: AppEntry) => resolveApp(app, undefined)

describe('the catalogue', () => {
	test('it lists the sixteen public app repositories, not the template', () => {
		expect(APPS.map((a) => a.slug).sort()).toEqual(
			['agents', 'apps', 'calculator', 'containers', 'dns', 'keychain', 'notebooks', 'notes', 'pages', 'processes', 'projects', 'services', 'skills', 'telemetry', 'terminal', 'todos'],
		)
		expect(new Set(APPS.map((a) => a.slug)).size).toBe(16)
		for (const app of APPS) {
			expect(app.repo).toBe(`neocloud-${app.slug}`)
			expect(app.repo).not.toContain('template')
			expect(appRepoUrl(app)).toBe(`https://github.com/flying-dice/${app.repo}`)
			expect(assetPattern(app)).toBe(`${app.slug}-*.tar.gz`)
			expect(APP_CATEGORIES.some((c) => c.id === app.category)).toBe(true)
			expect(app.highlights.length).toBeGreaterThan(0)
		}
		expect(findApp('neocloud-app-template')).toBeUndefined()
	})

	test('neocloud and neoc are lowercase in what we write', () => {
		const prose = APPS.flatMap((a) => [a.name, a.summary, ...a.highlights, ...a.notes]).join('\n')
		expect(prose).not.toMatch(/NeoCloud|Neocloud|NEOCLOUD|\bNeoc\b/)
	})

	test('Pages is a planned scaffold, with its own name and no capability list copied from the template', () => {
		const pages = findApp('pages')!
		expect(pages.stage).toBe('planned')
		expect(pages.name).toBe('Pages')
		expect(pages.name).not.toMatch(/starter/i)
		expect(pages.capabilities).toBeNull()
		expect(pages.summary.toLowerCase()).toContain('planned')
		expect(APPS.filter((a) => a.stage).map((a) => a.slug)).toEqual(['pages'])
	})

	test('Apps Desktop is named as such, has no design preview, and shares the registry', () => {
		const desktop = findApp('apps')!
		expect(desktop.name).toBe('Apps Desktop')
		expect(desktop.preview).toBeNull()
		expect(desktop.repo).toBe('neocloud-apps')
		expect(desktop.capabilities?.resources).toContain('kv://apps/registry')
	})

	test('status follows the real releases: release, preview, source only, planned', () => {
		const status = (slug: string) => view(findApp(slug)!).status
		for (const slug of ['todos', 'notes', 'calculator', 'apps']) expect(status(slug)).toBe('release')
		for (const slug of ['agents', 'containers', 'dns', 'keychain', 'notebooks', 'projects', 'skills', 'telemetry']) expect(status(slug)).toBe('preview')
		for (const slug of ['processes', 'services', 'terminal']) expect(status(slug)).toBe('source')
		expect(status('pages')).toBe('planned')
		expect(APPS.map((a) => unchecked(a).status).filter((s) => s !== 'planned')).toEqual(Array(15).fill('unknown'))
	})
})

describe('design previews', () => {
	const withPreview = APPS.filter((a) => a.preview)

	test('every app but Apps Desktop has one, matched to the pinned file by exact name', () => {
		expect(withPreview.length).toBe(15)
		for (const app of withPreview) {
			const p = app.preview!
			expect(p.source).toMatch(new RegExp(`^\\d{2}-${app.slug}\\.png$`))
			expect(p.file).toBe(`${app.slug}.png`)
			expect(previewUrl(p)).toBe(`/app-previews/${app.slug}.png`)
			expect(previewSourceUrl(p)).toBe(`https://github.com/flying-dice/neocloud-apps/blob/${DESIGN_COMMIT}/design/2026-12-03-migration-review/${p.source}`)
		}
		expect(DESIGN_COMMIT).toBe('bfb6c0c06ed44d9dfe0c6b226ed6769508f802b2')
		// numbered 01-15 as the pinned directory's README orders them: each number once
		expect(withPreview.map((a) => a.preview!.source.slice(0, 2)).sort()).toEqual(Array.from({ length: 15 }, (_, i) => String(i + 1).padStart(2, '0')))
	})

	test('each local file is the pinned picture: a PNG whose hash is recorded, in the data and in SOURCE.md', () => {
		const note = readFileSync(path.join(ROOT, 'public', 'app-previews', 'SOURCE.md'), 'utf8')
		expect(note).toContain(DESIGN_COMMIT)
		for (const app of withPreview) {
			const file = path.join(ROOT, 'public', 'app-previews', app.preview!.file)
			expect(existsSync(file)).toBe(true)
			const bytes = readFileSync(file)
			expect([...bytes.subarray(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47])
			expect(createHash('sha256').update(bytes).digest('hex')).toBe(app.preview!.sha256)
			expect(note).toContain(app.preview!.sha256)
			expect(note).toContain(`\`${app.preview!.source}\``)
		}
	})

	test('no preview is requested on the home page or by a card', () => {
		const read = (p: string) => readFileSync(path.join(ROOT, 'src', p), 'utf8')
		for (const file of ['lib/routes/Home.svelte', 'lib/components/apps/AppCard.svelte', 'lib/components/site/SearchPalette.svelte', 'lib/routes/Apps.svelte']) {
			expect(read(file)).not.toMatch(/previewUrl|app-previews|<img/)
		}
		expect(read('lib/routes/AppDetail.svelte')).toContain('loading="lazy"')
	})
})

describe('apps search', () => {
	const names = (q: Parameters<typeof searchApps>[0], v = view) => searchApps(q, v).map((h) => h.app.slug)

	test('an empty query lists every app, installable ones first', () => {
		const all = names({})
		expect(all.length).toBe(16)
		const order = searchApps({}, view).map((h) => STATUS_ORDER.indexOf(h.view.status))
		expect(order).toEqual([...order].sort((a, b) => a - b))
		expect(all.slice(0, 4).sort()).toEqual(['apps', 'calculator', 'notes', 'todos'])
		expect(all.at(-1)).toBe('pages')
	})

	test('text matches names, tags, summaries and every word must match', () => {
		expect(names({ q: 'todos' })).toContain('todos')
		expect(names({ q: 'docker' })).toEqual(expect.arrayContaining(['containers']))
		expect(names({ q: 'postgres notes' })).toEqual(expect.arrayContaining(['notes']))
		expect(names({ q: 'postgres notes' })).not.toContain('calculator')
		expect(names({ q: '  TODOS  ' })).toEqual(['todos'])
		expect(names({ q: 'zzzz' })).toEqual([])
	})

	test('an app whose name answers the query ranks above one that only carries it as a tag', () => {
		expect(names({ q: 'agent' })[0]).toBe('agents')
		expect(names({ q: 'dns' })[0]).toBe('dns')
		expect(names({ q: 'note' }).slice(0, 2).sort()).toEqual(['notebooks', 'notes'])
	})

	test('category and status narrow the list', () => {
		expect(names({ category: 'agents' }).sort()).toEqual(['agents', 'skills'])
		expect(names({ status: 'preview' }).length).toBe(8)
		expect(names({ status: 'source' }).sort()).toEqual(['processes', 'services', 'terminal'])
		expect(names({ status: 'planned' })).toEqual(['pages'])
		expect(names({ status: 'release', category: 'productivity' }).sort()).toEqual(['calculator', 'notes', 'todos'])
		expect(names({ status: 'release', category: 'agents' })).toEqual([])
		expect(names({ q: 'prerelease' }).length).toBe(8)
	})

	test('nothing was checked: the apps are "unconfirmed", not "source only"', () => {
		expect(names({ status: 'source' }, unchecked)).toEqual([])
		expect(names({ status: 'unknown' }, unchecked).length).toBe(15)
	})

	test('there is something to reset only when a filter is on', () => {
		expect(isFiltered({ q: '', category: 'all', status: 'all' })).toBe(false)
		expect(isFiltered({ q: '  ', category: 'all', status: 'all' })).toBe(false)
		expect(isFiltered({ q: 'x', category: 'all', status: 'all' })).toBe(true)
		expect(isFiltered({ q: '', category: 'agents', status: 'all' })).toBe(true)
		expect(isFiltered({ q: '', category: 'all', status: 'preview' })).toBe(true)
	})
})

describe('global search', () => {
	const hrefs = (q: string) => flatRows(globalSearch(q, view)).map((r) => r.href)

	test('apps and packages are separate labelled groups', () => {
		const groups = globalSearch('json', view)
		expect(groups.map((g) => [g.id, g.label])).toEqual([
			['apps', 'neocloud apps'],
			['packages', 'Packages'],
		])
	})

	test('an app result opens the app product route; a native result opens its existing package route', () => {
		const groups = globalSearch('todos', view)
		const app = groups[0]!.rows[0]!
		expect(app).toMatchObject({ kind: 'app', href: '#/apps/todos' })
		const modules = globalSearch('serde_json', view)[1]!.rows.filter((r) => r.kind === 'module')
		expect(modules[0]).toMatchObject({ kind: 'module', href: '#/p/serde_json' })
		// every row of each group opens a route of its own kind
		for (const row of flatRows(globalSearch('', view))) {
			if (row.kind === 'app') expect(row.href).toBe(`#/apps/${row.app.slug}`)
			if (row.kind === 'module') expect(row.href).toBe(`#/p/${row.entry.library}`)
		}
	})

	test('a word found in both catalogues shows both groups', () => {
		const groups = globalSearch('agents', view)
		expect(groups[0]!.rows.some((r) => r.kind === 'app')).toBe(true)
		expect(groups[1]!.rows.some((r) => r.kind === 'module')).toBe(true)
	})

	test('each group ends in a row that carries the query to its own full search', () => {
		const [apps, modules] = globalSearch('postgres', view)
		expect(apps!.rows.at(-1)).toMatchObject({ kind: 'all', href: '#/apps?q=postgres' })
		expect(modules!.rows.at(-1)).toMatchObject({ kind: 'all', href: '#/browse?q=postgres' })
		expect(hrefs('')).toContain('#/apps')
		expect(hrefs('')).toContain('#/browse')
	})

	test('a group shows at most its limit and says how many matched', () => {
		const [apps] = globalSearch('', view, 3)
		expect(apps!.rows.filter((r) => r.kind === 'app').length).toBe(3)
		expect(apps!.total).toBe(16)
		const [, modules] = globalSearch('', view, 2)
		expect(modules!.rows.filter((r) => r.kind !== 'all').length).toBe(2)
		// the packages group is the whole catalogue: the native modules and the source Luau packages
		expect(modules!.total).toBe(PACKAGES.length + LUAU_PACKAGES.length)
	})

	test('nothing matching still leaves both full searches reachable by keyboard', () => {
		const groups = globalSearch('qqqzzz', view)
		expect(groups.map((g) => g.total)).toEqual([0, 0])
		expect(flatRows(groups).map((r) => r.kind)).toEqual(['all', 'all'])
		expect(flatRows(groups)[0]!.href).toBe('#/apps?q=qqqzzz')
	})

	test('Enter opens the best real result, never an empty "browse all" row', () => {
		const open = (q: string) => {
			const groups = globalSearch(q, view)
			return flatRows(groups)[defaultRow(groups, q)]!
		}
		expect(open('hyper')).toMatchObject({ kind: 'module', href: '#/p/hyper' })
		expect(open('notebooks')).toMatchObject({ kind: 'app', href: '#/apps/notebooks' })
		expect(open('agents')).toMatchObject({ kind: 'app', href: '#/apps/agents' })
		expect(open('serde_json')).toMatchObject({ kind: 'module', href: '#/p/serde_json' })
		// an exact module name beats an app that only carries the word as a tag
		expect(open('keyring')).toMatchObject({ kind: 'module', href: '#/p/keyring' })
		expect(open('')).toMatchObject({ kind: 'app' })
		// nothing real matches: the first full search is all there is, and it is still a link
		expect(open('qqqzzz')).toMatchObject({ kind: 'all', href: '#/apps?q=qqqzzz' })
	})
})
