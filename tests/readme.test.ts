import { expect, test } from 'bun:test'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { APPS } from '../src/lib/data/apps'
import { PACKAGES } from '../src/lib/data/packages'
import { renderMarkdown, safeHref, safeImage } from '../src/lib/markdown'
import { MAX_README_BYTES, parseCachedReadme, readBounded, readmeBlobUrl, readmeRawUrl, readmeText, TooLarge } from '../src/lib/readme-source'

const REPO = 'neoc-vnd-serde-json'
const BLOB = 'https://github.com/flying-dice/neoc-vnd-serde-json/blob/main'
const render = (md: string) => renderMarkdown(md, REPO)

test('raw HTML and syntax in text and code is escaped, never emitted', async () => {
	const html = await render('<script>alert(1)</script> <img src=x onerror=alert(1)> **b**\n\n```luau\nlocal a = "<b>&</b>" -- <i>\n```\n\n```text\n<u>x</u>\n```\n\n`<em>`')
	expect(html).not.toMatch(/<(script|img|b|i|u|em)[ >]/)
	expect(html).toContain('&lt;script&gt;')
	expect(html).toContain('&lt;b&gt;')
	expect(html).toContain('&lt;u&gt;x&lt;/u&gt;')
	expect(html).toContain('<strong>b</strong>')
})

test('highlighted fences keep their text and only carry palette colours', async () => {
	const html = await render('```sh\necho "$HOME" # <hi>\n```\n```json\n{"a": 1}\n```')
	expect(html).toContain('class="code-token')
	expect(html.replace(/<[^>]+>/g, '')).toContain('echo &quot;$HOME&quot; # &lt;hi&gt;')
	for (const [, style] of html.matchAll(/style="([^"]*)"/g)) expect(style).toMatch(/^(--code-(light|dark):#[0-9a-f]{6};?)+$/)
})

test('relative files and fragments resolve to the repository blob URL; unsafe links lose the link', async () => {
	const html = await render(
		'[t](types/serde_json.d.luau) [f](#recovered) [up](../../../elsewhere) [js](javascript:alert(1)) [d](data:text/html,x) [a](https://example.com/x "t") [m](mailto:a@b.c) [s](//evil.example/x) [b](\\\\evil.example)',
	)
	expect(html).toContain(`href="${BLOB}/types/serde_json.d.luau"`)
	expect(html).toContain(`href="${BLOB}/README.md#recovered"`)
	expect(html).toContain('href="https://example.com/x"')
	expect(html).toContain('href="mailto:a@b.c"')
	expect(html).toContain('href="https://evil.example/x"') // an absolute https link, rel-protected
	expect(html).not.toMatch(/href="(javascript|data):|href="#|elsewhere/) // a javascript: or data: link is not even parsed as one
	expect(html).not.toContain('title=')
	expect((html.match(/<a /g) ?? []).length).toBe(html.match(/rel="noreferrer noopener"/g)!.length)
	expect(safeHref('../../../x', REPO)).toBeNull()
	expect(safeHref('\\\\evil.example', REPO)).toBeNull()
})

test('a single leading slash is the repository root; nothing resolves out of the branch tree', async () => {
	const raw = `https://raw.githubusercontent.com/flying-dice/${REPO}/main`
	expect(safeHref('/docs/guide.md#Top', REPO)).toBe(`${BLOB}/docs/guide.md#Top`)
	expect(safeHref('docs/guide.md', REPO)).toBe(`${BLOB}/docs/guide.md`)
	expect(safeHref('#recovered-from-history', REPO)).toBe(`${BLOB}/README.md#recovered-from-history`)
	expect(safeHref('//example.com/x', REPO)).toBe('https://example.com/x')
	for (const out of ['../README.md', '/../README.md', '../../other-repo', '/../../x', '%2e%2e/README.md', '/\\\\evil.example', '\\\\evil.example']) expect(safeHref(out, REPO)).toBeNull()
	expect(safeImage('/docs/a.png', REPO)).toBe(`${raw}/docs/a.png`)
	expect(safeImage('docs/a.png', REPO)).toBe(`${raw}/docs/a.png`)
	for (const out of ['../a.png', '/../a.png', '%2e%2e/a.png']) expect(safeImage(out, REPO)).toBeNull()
	const html = await render('[root](/types/x.luau) [up](../README.md) ![shot](/docs/a.png)')
	expect(html).toContain(`href="${BLOB}/types/x.luau"`)
	expect(html).toContain(`src="${raw}/docs/a.png"`)
	expect(html).not.toContain('>up</a>')
})

test('the hyper-style <details> wrapper becomes a native collapsed details with generated tags only', async () => {
	const doc = (summary: string, tag = '<details>') => `${tag}\n<summary>${summary}</summary>\n\n\`\`\`sh\necho "<hi>"\n\`\`\`\n\n</details>`
	const plain = await render(doc('Script'))
	expect(plain).toMatch(/^<details>\n<summary>Script<\/summary>\n<pre><code>[\s\S]*<\/code><\/pre>\n<\/details>\n$/)
	expect(plain).toContain('&lt;hi&gt;')
	const code = await render(doc('<code>get-library.sh</code> in full'))
	expect(code).toContain('<summary><code>get-library.sh</code> in full</summary>')
	// the summary text is escaped, never passed through
	expect(await render(doc('<code>a&amp;b</code> &lt;x&gt;'))).toContain('<summary><code>a&amp;amp;b</code> &amp;lt;x&amp;gt;</summary>')
	for (const bad of [
		doc('s', '<details open>'),
		doc('s', '<details onclick="x">'),
		doc('<summary class="a">s'),
		doc('<a href="x">s</a>'),
		doc('<code>a<b</code>'),
		doc('<code onclick="x">s</code>'),
		doc(''),
		'<details>\n<summary>s</summary>\n\nno closing tag\n',
		`- <details>\n  <summary>s</summary>\n\n  x\n\n  </details>`,
		'```\n<details>\n<summary>s</summary>\n```\n\n</details>',
		'<details><summary>s</summary>\n\nx\n\n</details>',
	]) {
		const out = await render(bad)
		expect(out).not.toMatch(/<\/?(details|summary)[ >]/)
		expect(out).not.toMatch(/<(a|img|code|details|summary)\b[^>]* (open|class|onclick|href)=/)
	}
})

test('the cache entry is one self-contained, validated file per repository', () => {
	const good = { version: 1, repo: REPO, text: '# hi\n', etag: 'W/"x"', checkedAt: '2026-12-09T00:00:00Z' }
	expect(parseCachedReadme(good, REPO)).toEqual(good)
	expect(parseCachedReadme({ ...good, etag: undefined }, REPO)?.etag).toBeUndefined()
	const bads = [null, 'x', [], { ...good, version: 2 }, { ...good, repo: 'other' }, { ...good, text: 5 }, { ...good, text: '  ' }, { ...good, text: 'a\0' }, { ...good, text: 'x'.repeat(MAX_README_BYTES + 1) }, { ...good, etag: 5 }, { ...good, checkedAt: undefined }]
	for (const bad of bads) expect(parseCachedReadme(bad, REPO)).toBeNull()
})

test('only first-party raster images render; badges and other hosts become links or text', async () => {
	const html = await render(
		[
			`![ok](docs/a.png) ![abs](https://raw.githubusercontent.com/flying-dice/neoc/main/b.PNG)`,
			`![ci](https://github.com/flying-dice/${REPO}/actions/workflows/ci.yml/badge.svg)`,
			`![svg](docs/x.svg) ![other](https://example.com/p.png) ![js](javascript:1)`,
			`[![nested](https://img.shields.io/x.png)](https://example.com/t)`,
		].join('\n'),
	)
	expect(html).toContain(`<img src="https://raw.githubusercontent.com/flying-dice/${REPO}/main/docs/a.png" alt="ok"`)
	expect(html).toContain('src="https://raw.githubusercontent.com/flying-dice/neoc/main/b.PNG"')
	expect((html.match(/<img /g) ?? []).length).toBe(2)
	expect(html).toContain('>ci</a>')
	expect(html).toMatch(/<a href="https:\/\/example.com\/p.png"[^>]*>other<\/a>/)
	expect(html).toContain('<a href="https://example.com/t" target="_blank" rel="noreferrer noopener">nested</a>')
	expect(html).not.toMatch(/(src|href)="javascript:/)
})

test('headings step down one level and carry no id', async () => {
	const html = await render('# One\n\n###### Six')
	expect(html).toContain('<h2>One</h2>')
	expect(html).toContain('<h6>Six</h6>')
	expect(html).not.toContain('id=')
})

test('tables and lists render', async () => {
	const html = await render('| a | b |\n|---|---|\n| 1 | 2 |\n\n- x\n  - y\n1. z')
	expect(html).toContain('<table>')
	expect(html).toContain('<td>2</td>')
	expect(html).toContain('<ul>')
	expect(html).toContain('<ol>')
})

test('a README is rejected, never truncated, when it is too large, binary or not UTF-8', async () => {
	const big = new Response(new ReadableStream({ start(c) { c.enqueue(new Uint8Array(MAX_README_BYTES)); c.enqueue(new Uint8Array(1)); c.close() } }))
	await expect(readBounded(big)).rejects.toBeInstanceOf(TooLarge)
	const declared = new Response('x', { headers: { 'content-length': String(MAX_README_BYTES + 1) } })
	await expect(readBounded(declared)).rejects.toBeInstanceOf(TooLarge)
	const exact = await readBounded(new Response(new Uint8Array(MAX_README_BYTES).fill(97)))
	expect(exact.length).toBe(MAX_README_BYTES)
	expect(readmeText(new Uint8Array([0xff, 0xfe])).ok).toBe(false)
	expect(readmeText(new TextEncoder().encode('a\0b')).ok).toBe(false)
	expect(readmeText(new TextEncoder().encode('  \n')).ok).toBe(false)
	expect(readmeText(new TextEncoder().encode('# ok\n'))).toEqual({ ok: true, text: '# ok\n' })
})

test('sources are derived from the catalogue: one fixed main README URL per repo', () => {
	for (const p of [...PACKAGES, ...APPS]) {
		expect(readmeRawUrl(p.repo)).toBe(`https://raw.githubusercontent.com/flying-dice/${p.repo}/main/README.md`)
		expect(readmeBlobUrl(p.repo)).toBe(`https://github.com/flying-dice/${p.repo}/blob/main/README.md`)
	}
	expect(readmeRawUrl('../x')).toBeNull()
	expect(readmeRawUrl('a/b')).toBeNull()
})

// the real synced READMEs, when `bun run sync:readme` has produced them
const dir = path.join(import.meta.dirname, '..', 'src', 'generated', 'readmes')
test.skipIf(!existsSync(dir))('every real README (native modules and neocloud apps) renders in full, with no raw HTML, scripts or stray links', async () => {
	for (const p of [...PACKAGES, ...APPS]) {
		const file = path.join(dir, `${p.repo}.json`)
		if (!existsSync(file)) continue
		const cached = parseCachedReadme(JSON.parse(readFileSync(file, 'utf8')), p.repo)
		expect(cached).not.toBeNull()
		const source = cached!.text
		const html = await renderMarkdown(source, p.repo)
		expect(html).not.toMatch(/<(script|iframe|style|svg)\b|\son\w+=|javascript:/i)
		// a wrapper written as the one supported shape is a native collapsed details, not text
		if (/^<details>\n<summary>[^\n<]*(<code>[^<]*<\/code>[^\n<]*)*<\/summary>$/m.test(source)) expect(html).toContain('<details>\n<summary>')
		for (const [, href] of html.matchAll(/href="([^"]*)"/g)) expect(href).toMatch(/^(https?:|mailto:)/)
		// the last line of the source reaches the output: nothing was cut off
		const lastWords = source.trim().split('\n').pop()!.replace(/[`*_>#\-\[\]()|]/g, ' ').split(/\s+/).filter((w) => /^[A-Za-z]{4,}$/.test(w)).slice(-2)
		const text = html.replace(/<[^>]+>/g, ' ')
		for (const word of lastWords) expect(text).toContain(word)
	}
}, 30_000)


test('an app README resolves against its own repository, and trust rules apply unchanged', async () => {
	const repo = 'neocloud-agents'
	const blob = 'https://github.com/flying-dice/neocloud-agents/blob/main'
	const html = await renderMarkdown('[Requirements](requirements/index.md) · [up](../x.md) <script>x</script> [releases](https://github.com/flying-dice/neocloud-agents/releases)', repo)
	expect(html).toContain(`href="${blob}/requirements/index.md"`)
	expect(html).toContain('href="https://github.com/flying-dice/neocloud-agents/releases"')
	expect(html).not.toContain('>up</a>')
	expect(html).not.toContain('<script')
	expect(safeHref('requirements/index.md', repo)).toBe(`${blob}/requirements/index.md`)
	expect(parseCachedReadme({ version: 1, repo, text: '# ok', checkedAt: 'x' }, repo)).not.toBeNull()
	// a cache file for another repository is not this app's README
	expect(parseCachedReadme({ version: 1, repo: 'neocloud-dns', text: '# ok', checkedAt: 'x' }, repo)).toBeNull()
})
