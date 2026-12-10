import { afterEach, describe, expect, test } from 'bun:test'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { APPS } from '../src/lib/data/apps'
import { LUAU_PACKAGES } from '../src/lib/data/luau'
import { PACKAGES } from '../src/lib/data/packages'
import { renderMarkdown, safeHref, safeImage } from '../src/lib/markdown'
import {
	curatedReadmeSources,
	isReadmeRawUrl,
	parseCacheFile,
	parseCachedReadme,
	README_FILE,
	readmeBlobUrl,
	readmeKey,
	readmeRawUrl,
	resolveSource,
	staleCacheFiles,
	UPSTREAM_SOURCES,
	upstreamReadme,
	type ReadmeSource,
} from '../src/lib/readme-source'

const src = (slug: string): ReadmeSource => {
	const p = LUAU_PACKAGES.find((x) => x.slug === slug)!
	return upstreamReadme(p.source)!
}
const ARCHIVIST = src('archivist')
const BATTERIES = src('flipbook-batteries')
const DOTENV = src('lute-dotenv')
const NATIVE = 'neoc-vnd-serde-json'

describe('the allowlist', () => {
	test('exactly the curated upstream repositories, at their curated ref, as README.md', () => {
		expect(UPSTREAM_SOURCES.map((s) => `${s.owner}/${s.repo}@${s.ref}:${s.file}`)).toEqual([
			'flipbook-labs/archivist@main:README.md',
			'erlcx/lute-dotenv@main:README.md',
			'Nicell/lynx@main:README.md',
			'flipbook-labs/flipbook-batteries@main:README.md',
			'flying-dice/neoc-rc@main:README.md', // first-party: it keeps the bare flying-dice name as its key
		])
		for (const p of LUAU_PACKAGES) expect(readmeRawUrl(upstreamReadme(p.source)!)).toBe(`https://raw.githubusercontent.com/${p.source.owner}/${p.source.repo}/main/README.md`)
	})

	test('anything else is refused: another owner, repo, ref or file, even one that looks right', () => {
		const ok = { ...ARCHIVIST }
		expect(resolveSource(ok)).toEqual(ARCHIVIST)
		for (const bad of [
			{ ...ok, owner: 'evil' },
			{ ...ok, owner: 'Flipbook-Labs' },
			{ ...ok, repo: 'archivist2' },
			{ ...ok, ref: 'master' },
			{ ...ok, ref: '../main' },
			{ ...ok, file: 'docs/README.md' },
			{ owner: 'flying-dice', repo: '../x', ref: 'main', file: 'README.md' },
			{ owner: 'flying-dice', repo: 'neoc-vnd-hyper', ref: 'dev', file: 'README.md' },
			{ owner: 'flying-dice', repo: 'neoc-vnd-hyper', ref: 'main', file: 'SECURITY.md' },
		]) {
			expect(resolveSource(bad)).toBeNull()
			expect(readmeRawUrl(bad)).toBeNull()
			expect(readmeBlobUrl(bad)).toBeNull()
		}
		// a name is a flying-dice repository only, as before; a namespaced cache key is not a name
		expect(resolveSource('neoc-vnd-hyper')).toEqual({ owner: 'flying-dice', repo: 'neoc-vnd-hyper', ref: 'main', file: README_FILE })
		for (const key of ['flipbook-labs@archivist', 'flipbook-labs/archivist', '../x', '', 'a b']) expect(readmeRawUrl(key)).toBeNull()
		// a resolved native source resolves to itself (the sync passes it around)
		expect(resolveSource(resolveSource('neoc-vnd-hyper')!)).toEqual(resolveSource('neoc-vnd-hyper')!)
	})

	test('the hostname guard accepts only the exact raw-content URL', () => {
		const ok = readmeRawUrl(ARCHIVIST)!
		expect(isReadmeRawUrl(ok, ARCHIVIST)).toBe(true)
		for (const bad of [
			ok.replace('raw.githubusercontent.com', 'raw.githubusercontent.com.evil.example'),
			ok.replace('raw.githubusercontent.com', 'evil.example'),
			ok.replace('https:', 'http:'),
			ok.replace('https://', 'https://user:pass@'),
			ok.replace('https://raw.githubusercontent.com', 'https://raw.githubusercontent.com:8443'),
			`${ok}?token=1`,
			`${ok}#x`,
			ok.replace('/main/', '/dev/'),
			ok.replace('flipbook-labs', 'someone'),
			'https://github.com/flipbook-labs/archivist/blob/main/README.md',
			'not a url',
		]) expect(isReadmeRawUrl(bad, ARCHIVIST)).toBe(false)
	})
})

describe('cache keys', () => {
	test('native and app keys are exactly what they were; upstreams are namespaced owner@repo', () => {
		for (const repo of [...PACKAGES.map((p) => p.repo), ...APPS.map((a) => a.repo)]) expect(readmeKey(resolveSource(repo)!)).toBe(repo)
		expect(UPSTREAM_SOURCES.map(readmeKey)).toEqual(['flipbook-labs@archivist@main', 'erlcx@lute-dotenv@main', 'Nicell@lynx@main', 'flipbook-labs@flipbook-batteries@main', 'neoc-rc'])
	})

	test('no two READMEs share a key, and a namespaced key can never equal a repository name', () => {
		const keys = [...PACKAGES.map((p) => p.repo), ...APPS.map((a) => a.repo), ...UPSTREAM_SOURCES.map(readmeKey)]
		expect(new Set(keys).size).toBe(keys.length)
		// "@" is not allowed in a repository name, so nothing under flying-dice can be named like an upstream key
		for (const key of UPSTREAM_SOURCES.map(readmeKey).filter((k) => k.includes('@'))) expect(readmeRawUrl(key)).toBeNull()
		// first-party neoc-rc is a plain flying-dice repository: its key is the bare name, as a native module's would be
		expect(readmeKey(upstreamReadme(LUAU_PACKAGES.find((p) => p.slug === 'rc')!.source)!)).toBe('neoc-rc')
		expect(readmeRawUrl('neoc-rc')).toBe('https://raw.githubusercontent.com/flying-dice/neoc-rc/main/README.md')
		// an upstream with the same repository name as a native module still gets a different key
		expect(readmeKey({ owner: 'someone', repo: 'neoc-vnd-hyper', ref: 'main', file: README_FILE })).not.toBe('neoc-vnd-hyper')
	})

	test('a cache file belongs to one key: another README\'s file, or a bare repo name, is not accepted', () => {
		const key = readmeKey(ARCHIVIST)
		const good = { version: 1, repo: key, text: '# Archivist\n', checkedAt: '2026-12-10T00:00:00Z' }
		expect(parseCachedReadme(good, key)).toEqual(good)
		expect(parseCachedReadme(good, 'archivist')).toBeNull()
		expect(parseCachedReadme(good, readmeKey(BATTERIES))).toBeNull()
		expect(parseCachedReadme({ ...good, repo: 'archivist' }, key)).toBeNull()
		expect(parseCachedReadme({ ...good, text: '  ' }, key)).toBeNull()
	})
})

describe('rendering an upstream README', () => {
	test('relative links and images resolve against the upstream owner, repository and ref, not flying-dice', async () => {
		const blob = 'https://github.com/flipbook-labs/archivist/blob/main'
		const html = await renderMarkdown('[c](CONTRIBUTING.md) [r](/docs/x.md#a) [f](#install) [up](../x.md) [abs](https://example.com/y)', ARCHIVIST)
		expect(html).toContain(`href="${blob}/CONTRIBUTING.md"`)
		expect(html).toContain(`href="${blob}/docs/x.md#a"`)
		expect(html).toContain(`href="${blob}/README.md#install"`)
		expect(html).toContain('href="https://example.com/y"')
		expect(html).not.toContain('>up</a>')
		expect(html).not.toContain('flying-dice')
		expect(safeHref('./examples', DOTENV)).toBe('https://github.com/erlcx/lute-dotenv/blob/main/examples')
		expect(readmeBlobUrl(DOTENV)).toBe('https://github.com/erlcx/lute-dotenv/blob/main/README.md')
		expect(readmeBlobUrl(ARCHIVIST)).toBe('https://github.com/flipbook-labs/archivist/blob/main/README.md')
	})

	test('images come only from the README owner’s own raw content; badges and other owners become links', async () => {
		const logo = 'https://raw.githubusercontent.com/flipbook-labs/site/main/assets/logo.png'
		expect(safeImage(logo, BATTERIES)).toBe(logo)
		expect(safeImage('docs/a.png', BATTERIES)).toBe('https://raw.githubusercontent.com/flipbook-labs/flipbook-batteries/main/docs/a.png')
		// another owner's raw content is not first-party for this README, in either direction
		expect(safeImage('https://raw.githubusercontent.com/flying-dice/neoc/main/a.png', BATTERIES)).toBeNull()
		expect(safeImage(logo, NATIVE)).toBeNull()
		expect(safeImage('../a.png', BATTERIES)).toBeNull()
		const html = await renderMarkdown(`![ok](${logo}) ![ci](https://github.com/flipbook-labs/flipbook-batteries/actions/workflows/ci.yml/badge.svg) ![x](https://example.com/p.png)`, BATTERIES)
		expect((html.match(/<img /g) ?? []).length).toBe(1)
		expect(html).toContain(`src="${logo}"`)
		expect(html).toContain('>ci</a>')
	})

	test('an unlisted source renders no links or images at all, and nothing throws', async () => {
		const stranger = { owner: 'evil', repo: 'x', ref: 'main', file: 'README.md' }
		const html = await renderMarkdown('[a](https://example.com) ![i](https://raw.githubusercontent.com/evil/x/main/a.png) text', stranger)
		expect(html).not.toMatch(/<a |<img /)
		expect(html).toContain('text')
	})

	test('raw HTML in an upstream README (one that opens with a <div>) stays escaped text', async () => {
		const html = await renderMarkdown('<div align="center">\n\n<h1 align="center"><img src="x" onerror="alert(1)"> Title</h1>\n\n<script>alert(1)</script>\n\n</div>', BATTERIES)
		expect(html).not.toMatch(/<(div|h1|img|script)[ >]/)
		expect(html).toContain('&lt;script&gt;')
	})

	test('native READMEs resolve exactly as before', async () => {
		const blob = `https://github.com/flying-dice/${NATIVE}/blob/main`
		expect(safeHref('types/serde_json.d.luau', NATIVE)).toBe(`${blob}/types/serde_json.d.luau`)
		expect(safeImage('docs/a.png', NATIVE)).toBe(`https://raw.githubusercontent.com/flying-dice/${NATIVE}/main/docs/a.png`)
		expect(safeHref('https://github.com/flipbook-labs/archivist', NATIVE)).toBe('https://github.com/flipbook-labs/archivist')
	})
})

// the real synced READMEs, when `bun run sync:readme` has produced them
const dir = path.join(import.meta.dirname, '..', 'src', 'generated', 'readmes')
test.skipIf(!existsSync(dir))('every real upstream README renders in full, with no raw HTML, scripts or stray links', async () => {
	let seen = 0
	for (const source of UPSTREAM_SOURCES) {
		const file = path.join(dir, `${readmeKey(source)}.json`)
		if (!existsSync(file)) continue
		seen++
		const cached = parseCachedReadme(JSON.parse(readFileSync(file, 'utf8')), readmeKey(source))
		expect(cached).not.toBeNull()
		const html = await renderMarkdown(cached!.text, source)
		expect(html).not.toMatch(/<(script|iframe|style|svg|div|h1|img[^>]* onerror)\b|\son\w+=|javascript:/i)
		for (const [, href] of html.matchAll(/href="([^"]*)"/g)) expect(href).toMatch(/^(https?:|mailto:)/)
		for (const [, img] of html.matchAll(/src="([^"]*)"/g)) expect(img).toMatch(new RegExp(`^https://raw\\.githubusercontent\\.com/${source.owner}/`))
		const lastWords = cached!.text.trim().split('\n').pop()!.replace(/\]\([^)]*\)/g, ']').replace(/[`*_>#\-\[\]()|]/g, ' ').split(/\s+/).filter((w) => /^[A-Za-z]{4,}$/.test(w)).slice(-2)
		const text = html.replace(/<[^>]+>/g, ' ')
		for (const word of lastWords) expect(text).toContain(word)
	}
	// with a synced cache all of them are there (a partial cache is the offline-build case, not an error)
	expect(seen === 0 || seen === UPSTREAM_SOURCES.length).toBe(true)
}, 30_000)

describe('the sync fetches only the allowlist', () => {
	const realFetch = globalThis.fetch
	afterEach(() => {
		globalThis.fetch = realFetch
	})

	test('one fixed raw URL per source, no credentials, no redirects; an unlisted source makes no request', async () => {
		process.env.README_SYNC_TTL_MIN = '0' // always revalidate, so a cache on disk cannot hide the request
		const { syncRepo } = await import('../scripts/sync-readme')
		const calls: { url: string; init?: RequestInit }[] = []
		// a 500 keeps whatever is on disk and writes nothing, so this never touches the real cache
		globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
			calls.push({ url: String(url), init })
			return new Response('', { status: 500 })
		}) as typeof fetch
		for (const source of UPSTREAM_SOURCES) expect(await syncRepo(source)).toBe('kept-after-error')
		expect(await syncRepo('neoc-vnd-hyper')).toBe('kept-after-error')
		expect(calls.map((c) => c.url)).toEqual([
			...UPSTREAM_SOURCES.map((s) => `https://raw.githubusercontent.com/${s.owner}/${s.repo}/main/README.md`),
			'https://raw.githubusercontent.com/flying-dice/neoc-vnd-hyper/main/README.md',
		])
		for (const { init } of calls) {
			expect(init?.redirect).toBe('error')
			const headers = new Headers(init?.headers)
			expect(headers.has('authorization')).toBe(false)
		}
		calls.length = 0
		for (const stranger of [{ owner: 'evil', repo: 'archivist', ref: 'main', file: 'README.md' }, { ...ARCHIVIST, ref: 'dev' }, '../etc', 'a/b']) expect(await syncRepo(stranger)).toBe('kept-after-error')
		expect(calls).toEqual([])
	})
})

describe('cache identity and pruning', () => {
	const NATIVE_AND_APP_KEYS = [...PACKAGES.map((p) => p.repo), ...APPS.map((a) => a.repo)]

	test('all 39 synced names: the 34 native and app names unchanged, four namespaced upstream names with their ref, and first-party neoc-rc by its bare name', () => {
		const keys = curatedReadmeSources().map(readmeKey)
		expect(keys).toHaveLength(39)
		expect(new Set(keys).size).toBe(39)
		expect(keys.slice(0, 34)).toEqual(NATIVE_AND_APP_KEYS)
		expect(keys.slice(34)).toEqual(['flipbook-labs@archivist@main', 'erlcx@lute-dotenv@main', 'Nicell@lynx@main', 'flipbook-labs@flipbook-batteries@main', 'neoc-rc'])
	})

	test('the ref is part of an upstream key, encoded; native and app keys never carry one', () => {
		const at = (ref: string): ReadmeSource => ({ ...ARCHIVIST, ref })
		expect(readmeKey(at('main'))).toBe('flipbook-labs@archivist@main')
		expect(readmeKey(at('dev'))).not.toBe(readmeKey(at('main')))
		expect(readmeKey(at('release/1.0'))).toBe('flipbook-labs@archivist@release%2F1.0')
		expect(readmeKey(at('a@b'))).toBe('flipbook-labs@archivist@a%40b') // an "@" in a ref cannot forge another key
		for (const key of NATIVE_AND_APP_KEYS) expect(key).not.toContain('@')
	})

	test('a cache file is trusted only for the exact key it was written for, ref included', () => {
		const main = readmeKey(ARCHIVIST)
		const dev = readmeKey({ ...ARCHIVIST, ref: 'dev' })
		const file = JSON.stringify({ version: 1, repo: main, text: '# Archivist\n', checkedAt: '2026-12-10T00:00:00Z' })
		expect(parseCacheFile(file, main)?.text).toBe('# Archivist\n')
		expect(parseCacheFile(file, dev)).toBeNull()
		expect(parseCacheFile(file, 'flipbook-labs@archivist')).toBeNull() // the earlier, ref-less key
		expect(parseCacheFile(file, 'archivist')).toBeNull()
		// a file for another README, a different upstream, or a native name is not this one's
		expect(parseCacheFile(file, readmeKey(BATTERIES))).toBeNull()
		expect(parseCacheFile(file.replace(main, 'neoc-vnd-hyper'), 'neoc-vnd-hyper')?.repo).toBe('neoc-vnd-hyper') // native keys behave as ever
	})

	test('a corrupt cache file is no README, never an error', () => {
		const key = readmeKey(ARCHIVIST)
		for (const bad of ['', '{', 'not json', '[]', 'null', '"x"', '{"version":1}', '{"version":1,"repo":"' + key + '","text":5,"checkedAt":"x"}', '\0\0']) expect(parseCacheFile(bad, key)).toBeNull()
	})

	test('pruning removes only retired <name>.json caches: the old archived package and ref-less names go, native keys and temp files stay', () => {
		const keys = curatedReadmeSources().map(readmeKey)
		const onDisk = [
			...keys.map((k) => `${k}.json`),
			'lutest-dev@lutest.json', // the package that is no longer shipped
			'flipbook-labs@archivist.json', // the earlier key, without a ref
			'Nicell@lynx.json',
			'neoc-vnd-retired.json', // a native name that left the catalogue
			'neoc-vnd-hyper.json.tmp-123-abc', // another build's temp file
			'readmes.json.bak',
			'notes.md',
		]
		expect(staleCacheFiles(onDisk, keys)).toEqual(['lutest-dev@lutest.json', 'flipbook-labs@archivist.json', 'Nicell@lynx.json', 'neoc-vnd-retired.json'])
		expect(staleCacheFiles(keys.map((k) => `${k}.json`), keys)).toEqual([])
		for (const key of NATIVE_AND_APP_KEYS) expect(staleCacheFiles([`${key}.json`], keys)).toEqual([])
	})
})
