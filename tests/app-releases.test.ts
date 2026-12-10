import { describe, expect, test } from 'bun:test'
import {
	archiveName,
	archiveUrl,
	compareVersions,
	offerableRelease,
	parseAppReleaseCache,
	parseTag,
	releasePageUrl,
	resolveApp,
	selectAppRelease,
	validFacts,
} from '../src/lib/app-releases'
import { APPS } from '../src/lib/data/apps'

const todos = { slug: 'todos', repo: 'neocloud-todos' }
const BASE = 'https://github.com/flying-dice/neocloud-todos/releases'

/** a release as GitHub's list returns it, valid unless a test breaks one field */
function release(tag: string, over: Record<string, unknown> = {}, asset: Record<string, unknown> = {}) {
	const version = tag.slice(1)
	const name = `todos-${version}.tar.gz`
	return {
		tag_name: tag,
		draft: false,
		prerelease: /-/.test(tag),
		html_url: `${BASE}/tag/${tag}`,
		published_at: '2026-12-04T00:06:47Z',
		assets: [{ name, state: 'uploaded', size: 12781, browser_download_url: `${BASE}/download/${tag}/${name}`, ...asset }],
		...over,
	}
}

const tagOf = (facts: ReturnType<typeof selectAppRelease>) => facts?.release?.tag ?? null

describe('versions', () => {
	test('tags are vX.Y.Z with an optional prerelease and no build part', () => {
		expect(parseTag('v1.2.3')?.version).toBe('1.2.3')
		expect(parseTag('v0.1.0-recipe-preview.1')?.pre).toEqual(['recipe-preview', '1'])
		for (const bad of ['1.2.3', 'v1.2', 'v1.2.3+build', 'v1.2.3-', 'v01x.2.3', 'v1.2.3-a..b', '', 7, null, 'v1.2.3/../x']) expect(parseTag(bad)).toBeNull()
	})

	test('precedence follows semantic versioning, not text order', () => {
		const cmp = (a: string, b: string) => compareVersions(parseTag(a)!, parseTag(b)!)
		expect(cmp('v1.10.0', 'v1.9.0')).toBe(1)
		expect(cmp('v1.2.0', 'v1.2.0-rc.1')).toBe(1)
		expect(cmp('v1.2.0-rc.1', 'v1.2.0')).toBe(-1)
		expect(cmp('v0.1.0-rc.10', 'v0.1.0-rc.2')).toBe(1)
		expect(cmp('v0.1.0-preview.1', 'v0.1.0-rc.1')).toBe(-1) // alphanumeric identifiers compare as text
		expect(cmp('v1.0.0-1', 'v1.0.0-alpha')).toBe(-1) // a numeric identifier ranks below an alphanumeric one
		expect(cmp('v0.1.0-rc', 'v0.1.0-rc.1')).toBe(-1)
		expect(cmp('v2.0.0', 'v2.0.0')).toBe(0)
	})

	test('the archive and release URLs are rebuilt from the curated repository and the tag', () => {
		expect(archiveName('todos', '0.1.1')).toBe('todos-0.1.1.tar.gz')
		expect(archiveUrl(todos, 'v0.1.1')).toBe(`${BASE}/download/v0.1.1/todos-0.1.1.tar.gz`)
		expect(releasePageUrl(todos, 'v0.1.1')).toBe(`${BASE}/tag/v0.1.1`)
		expect(archiveUrl(todos, 'v0.1.1/../../x')).toBeNull()
		expect(archiveUrl({ slug: 'todos', repo: 'a/b' }, 'v1.0.0')).toBeNull()
	})
})

describe('which release is offered', () => {
	test('the newest stable release wins over a newer prerelease, and reports that preview', () => {
		const facts = selectAppRelease([release('v1.7.0-rc.1'), release('v1.6.1'), release('v1.6.0')], todos)!
		expect(facts.release?.tag).toBe('v1.6.1')
		expect(facts.release?.prerelease).toBe(false)
		expect(facts.newerPreview?.tag).toBe('v1.7.0-rc.1')
	})

	test('an older prerelease is not reported as newer', () => {
		const facts = selectAppRelease([release('v1.2.0'), release('v1.2.0-rc.1')], todos)!
		expect(facts.release?.tag).toBe('v1.2.0')
		expect(facts.newerPreview).toBeNull()
	})

	test('with no stable release the newest preview is offered, as a preview', () => {
		const facts = selectAppRelease([release('v0.1.0-rc.1'), release('v0.1.0-rc.2')], todos)!
		expect(facts.release?.tag).toBe('v0.1.0-rc.2')
		expect(facts.release?.prerelease).toBe(true)
		expect(facts.newerPreview).toBeNull()
	})

	test('the order of GitHub’s list and the publish dates do not matter', () => {
		const old = release('v0.1.1', { published_at: '2025-01-01T00:00:00Z' })
		const newer = release('v0.1.0', { published_at: '2026-12-09T00:00:00Z' })
		expect(tagOf(selectAppRelease([newer, old], todos))).toBe('v0.1.1')
		expect(tagOf(selectAppRelease([old, newer], todos))).toBe('v0.1.1')
		expect(tagOf(selectAppRelease([release('v1.10.0'), release('v1.9.0')], todos))).toBe('v1.10.0')
	})

	test('a draft is never offered', () => {
		expect(tagOf(selectAppRelease([release('v2.0.0', { draft: true }), release('v1.0.0')], todos))).toBe('v1.0.0')
		expect(tagOf(selectAppRelease([release('v2.0.0', { draft: undefined })], todos))).toBeNull()
	})

	test('a release flagged as a prerelease, or tagged like one, is a preview whatever the other signal says', () => {
		expect(selectAppRelease([release('v1.0.0', { prerelease: true })], todos)!.release?.prerelease).toBe(true)
		expect(selectAppRelease([release('v1.0.0-rc.1', { prerelease: false })], todos)!.release?.prerelease).toBe(true)
		// and so it does not displace a real stable release
		expect(tagOf(selectAppRelease([release('v1.0.0', { prerelease: true }), release('v0.9.0')], todos))).toBe('v0.9.0')
	})

	test('only the exact versioned, uploaded, non-empty asset counts', () => {
		const wrongName = release('v1.0.0', {}, { name: 'todos-1.0.1.tar.gz' })
		const other = release('v1.0.0', {}, { name: 'todos.tar.gz' })
		const zip = release('v1.0.0', {}, { name: 'todos-1.0.0.zip' })
		const starter = release('v1.0.0', {}, { name: 'todos-1.0.0.tar.gz.sha256' })
		const open = release('v1.0.0', {}, { state: 'open' })
		const empty = release('v1.0.0', {}, { size: 0 })
		const noSize = release('v1.0.0', {}, { size: undefined })
		const fraction = release('v1.0.0', {}, { size: 1.5 })
		for (const bad of [wrongName, other, zip, starter, open, empty, noSize, fraction]) expect(selectAppRelease([bad, release('v0.5.0')], todos)!.release?.tag).toBe('v0.5.0')
		expect(selectAppRelease([release('v1.0.0', { assets: [] })], todos)).toEqual({ release: null, newerPreview: null })
	})

	test('the asset and release URLs must be the canonical ones for the fixed repository', () => {
		const url = (u: string) => release('v1.0.0', {}, { browser_download_url: u })
		const bad = [
			url('https://github.com/evil/neocloud-todos/releases/download/v1.0.0/todos-1.0.0.tar.gz'),
			url('https://github.com/flying-dice/neocloud-notes/releases/download/v1.0.0/todos-1.0.0.tar.gz'),
			url('https://example.com/flying-dice/neocloud-todos/releases/download/v1.0.0/todos-1.0.0.tar.gz'),
			url('http://github.com/flying-dice/neocloud-todos/releases/download/v1.0.0/todos-1.0.0.tar.gz'),
			url(`${BASE}/download/v0.9.0/todos-1.0.0.tar.gz`),
			url(`${BASE}/download/v1.0.0/todos-1.0.0.tar.gz?token=x`),
			release('v1.0.0', { html_url: 'https://github.com/flying-dice/neocloud-notes/releases/tag/v1.0.0' }),
			release('v1.0.0', { html_url: undefined }),
		]
		for (const item of bad) expect(offerableRelease(item, todos)).toBeNull()
		expect(offerableRelease(release('v1.0.0'), todos)?.tag).toBe('v1.0.0')
	})

	test('an unusable tag is skipped, and so is anything that is not a release object', () => {
		const odd = [release('v1.0.0+build.5'), release('latest'), null, 'v1.0.0', 7, [], {}]
		expect(selectAppRelease(odd, todos)).toEqual({ release: null, newerPreview: null })
	})

	test('"no package" and "could not read" are different answers', () => {
		expect(selectAppRelease([], todos)).toEqual({ release: null, newerPreview: null })
		for (const unreadable of [undefined, null, {}, 'html', { message: 'rate limited' }]) expect(selectAppRelease(unreadable, todos)).toBeNull()
	})

	test('the published time is kept only when it is a real timestamp', () => {
		expect(selectAppRelease([release('v1.0.0')], todos)!.release?.publishedAt).toBe('2026-12-04T00:06:47Z')
		expect(selectAppRelease([release('v1.0.0', { published_at: 'yesterday' })], todos)!.release?.publishedAt).toBeNull()
	})
})

describe('what is shown for an app', () => {
	const synced = (release: unknown, newerPreview: unknown = null) => ({ checkedAt: '2026-12-10T00:00:00.000Z', facts: { release, newerPreview } as never })
	const stable = { tag: 'v1.2.0', version: '1.2.0', prerelease: false, size: 8284, publishedAt: null }
	const rc = { tag: 'v0.1.0-rc.2', version: '0.1.0-rc.2', prerelease: true, size: 450189, publishedAt: null }

	test('status follows the selected release, and every URL is rebuilt from it', () => {
		const release = resolveApp(todos, synced(stable))
		expect(release.status).toBe('release')
		expect(release.install?.channel).toBe('stable')
		expect(release.install?.archive).toBe('todos-1.2.0.tar.gz')
		expect(release.install?.archiveUrl).toBe(`${BASE}/download/v1.2.0/todos-1.2.0.tar.gz`)
		expect(release.install?.releaseUrl).toBe(`${BASE}/tag/v1.2.0`)
		const preview = resolveApp(todos, synced(rc))
		expect(preview.status).toBe('preview')
		expect(preview.install?.channel).toBe('preview')
	})

	test('no package is "source only" (or "planned" for a scaffold); not checked is "unconfirmed", never "source only"', () => {
		expect(resolveApp(todos, synced(null)).status).toBe('source')
		expect(resolveApp({ ...todos, stage: 'planned' }, synced(null)).status).toBe('planned')
		expect(resolveApp(todos, undefined)).toEqual({ status: 'unknown', install: null, checkedAt: null })
		expect(resolveApp({ ...todos, stage: 'planned' }, undefined).status).toBe('planned')
		expect(resolveApp(todos, synced(null)).install).toBeNull()
	})

	test('a stored release with a hostile tag is not offered', () => {
		const view = resolveApp(todos, synced({ ...stable, tag: 'v1.2.0/../../evil' }))
		expect(view.install).toBeNull()
	})
})

describe('the synced cache', () => {
	const entry = (facts: unknown, checkedAt = '2026-12-10T00:00:00.000Z') => ({ checkedAt, facts })
	const good = { release: { tag: 'v1.2.0', version: '1.2.0', prerelease: false, size: 10, publishedAt: null }, newerPreview: null }

	test('valid entries for curated apps survive; everything else is dropped', () => {
		const cache = parseAppReleaseCache(
			{
				version: 1,
				apps: {
					todos: entry(good),
					notes: entry({ release: null, newerPreview: null }),
					unknown_app: entry(good),
					calculator: entry({ release: { ...good.release, tag: 'v9.9.9' }, newerPreview: null }), // version disagrees with the tag
					dns: entry(good, 'not a date'),
					agents: entry({ release: { ...good.release, size: 0 }, newerPreview: null }),
					skills: entry({ release: { ...good.release, tag: 'v1.0.0-rc.1', version: '1.0.0-rc.1' }, newerPreview: null }), // a prerelease tag marked stable
				},
			},
			APPS,
		)
		expect(Object.keys(cache.apps).sort()).toEqual(['notes', 'todos'])
	})

	test('a wrong version or a non-object cache is empty', () => {
		expect(parseAppReleaseCache({ version: 2, apps: {} }, APPS).apps).toEqual({})
		expect(parseAppReleaseCache(null, APPS).apps).toEqual({})
		expect(parseAppReleaseCache('x', APPS).apps).toEqual({})
	})

	test('a newer preview must be a preview and really newer than a stable release', () => {
		const pre = { tag: 'v1.3.0-rc.1', version: '1.3.0-rc.1', prerelease: true, size: 5, publishedAt: null }
		expect(validFacts({ ...good, newerPreview: pre })).not.toBeNull()
		expect(validFacts({ ...good, newerPreview: { ...pre, tag: 'v1.1.0-rc.1', version: '1.1.0-rc.1' } })).toBeNull()
		expect(validFacts({ release: null, newerPreview: pre })).toBeNull()
		expect(validFacts({ ...good, newerPreview: good.release })).toBeNull()
	})
})
