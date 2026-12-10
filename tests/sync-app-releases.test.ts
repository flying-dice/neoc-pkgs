import { afterEach, beforeAll, beforeEach, expect, test } from 'bun:test'
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { parseAppReleaseEnvelope } from '../src/lib/app-releases'
import { APPS } from '../src/lib/data/apps'

// the script reads its flags, token and output directory when it loads; importing it does not run it
const ROOT = await mkdtemp(path.join(tmpdir(), 'neoc-pkgs-apps-'))
const DIR = path.join(ROOT, 'generated', 'app-releases')
process.env.GH_TOKEN = 'test-token'
process.env.APP_RELEASES_DIR = DIR
process.argv.push('--force')
let sync: typeof import('../scripts/sync-app-releases')
beforeAll(async () => {
	sync = await import('../scripts/sync-app-releases')
})

const realFetch = globalThis.fetch
beforeEach(async () => {
	await rm(path.join(ROOT, 'generated'), { recursive: true, force: true })
})
afterEach(() => {
	globalThis.fetch = realFetch
})

interface Call {
	url: string
	authorization: string | null
}
/** answer(call, n) returns a Response, an Error to throw, or a promise of either */
function mock(answer: (call: Call, n: number) => Response | Error | Promise<Response | Error>) {
	const calls: Call[] = []
	globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
		const headers = new Headers(init?.headers)
		const call = { url: String(input), authorization: headers.get('authorization') }
		calls.push(call)
		const out = await answer(call, calls.length)
		if (out instanceof Error) throw out
		return out
	}) as typeof fetch
	return calls
}

const item = (repo: string, slug: string, tag: string, over: Record<string, unknown> = {}) => {
	const base = `https://github.com/flying-dice/${repo}/releases`
	const name = `${slug}-${tag.slice(1)}.tar.gz`
	return {
		tag_name: tag,
		draft: false,
		prerelease: tag.includes('-'),
		html_url: `${base}/tag/${tag}`,
		published_at: '2026-12-03T21:12:59Z',
		assets: [{ name, state: 'uploaded', size: 22845, browser_download_url: `${base}/download/${tag}/${name}` }],
		...over,
	}
}
const notes = (tag: string, over: Record<string, unknown> = {}) => item('neocloud-notes', 'notes', tag, over)
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
const fileOf = (slug: string) => path.join(DIR, `${slug}.json`)
const stored = async (slug: string) => parseAppReleaseEnvelope(JSON.parse(await readFile(fileOf(slug), 'utf8')), { slug, repo: `neocloud-${slug}` })
const raw = (slug: string) => readFile(fileOf(slug), 'utf8')
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

test('one request to the public release list of the fixed repository, with the token on the API only', async () => {
	const calls = mock(() => json([notes('v1.7.0-rc.1'), notes('v1.6.1')]))
	expect(await sync.syncApp('notes')).toBe('updated')
	expect(calls.map((c) => c.url)).toEqual(['https://api.github.com/repos/flying-dice/neocloud-notes/releases?per_page=100'])
	expect(calls[0]!.authorization).toBe('Bearer test-token')
	const envelope = (await stored('notes'))!
	expect(envelope.facts.release?.tag).toBe('v1.6.1')
	expect(envelope.facts.newerPreview?.tag).toBe('v1.7.0-rc.1')
	expect(await sync.syncApp('notes')).toBe('unchanged')
})

test('a token GitHub refuses is dropped for one anonymous retry', async () => {
	const calls = mock((call) => (call.authorization ? json({ message: 'Bad credentials' }, 401) : json([notes('v1.6.1')])))
	expect(await sync.syncApp('notes')).toBe('updated')
	expect(calls.map((c) => c.authorization)).toEqual(['Bearer test-token', null])
	expect((await stored('notes'))!.facts.release?.tag).toBe('v1.6.1')
})

test('a list with no installable release, or a 404, is a definite "no package" that replaces what was stored', async () => {
	mock(() => json([notes('v1.6.1')]))
	await sync.syncApp('notes')
	mock(() => json([notes('v2.0.0', { draft: true })]))
	expect(await sync.syncApp('notes')).toBe('updated')
	expect((await stored('notes'))!.facts).toEqual({ release: null, newerPreview: null })
	mock(() => json([]))
	expect(await sync.syncApp('processes')).toBe('updated')
	expect((await stored('processes'))!.facts.release).toBeNull()
	mock(() => json({ message: 'Not Found' }, 404))
	expect(await sync.syncApp('services')).toBe('updated')
	expect((await stored('services'))!.facts.release).toBeNull()
})

test('good facts survive any failure byte for byte, and with none stored the app stays unknown', async () => {
	mock(() => json([notes('v1.6.1')]))
	await sync.syncApp('notes')
	const good = await raw('notes')
	for (const failure of [json({ message: 'rate limited' }, 403), json({}, 429), json({}, 500), json({}, 502), new Error('offline'), new Response('<html>', { status: 200 }), json({ not: 'a list' })]) {
		mock(() => (failure instanceof Response ? failure.clone() : failure))
		expect(await sync.syncApp('notes')).toBe('kept-after-error')
		expect(await raw('notes')).toBe(good)
		expect(await sync.syncApp('dns')).toBe('kept-after-error')
		expect(await readdir(DIR)).toEqual(['notes.json']) // no file for dns, and no temp file left behind
	}
})

test('an identical refresh keeps the facts and only moves the check time', async () => {
	mock(() => json([notes('v1.6.1')]))
	await sync.syncApp('notes')
	const before = JSON.parse(await raw('notes'))
	await sleep(5)
	expect(await sync.syncApp('notes')).toBe('unchanged')
	const after = JSON.parse(await raw('notes'))
	expect(after.facts).toEqual(before.facts)
	expect(Date.parse(after.checkedAt)).toBeGreaterThan(Date.parse(before.checkedAt))
})

test('a release that fails the rules is not offered even when the list is fine', async () => {
	const forged = notes('v1.8.0', { assets: [{ name: 'notes-1.8.0.tar.gz', state: 'uploaded', size: 5, browser_download_url: 'https://evil.example/notes-1.8.0.tar.gz' }] })
	mock(() => json([forged, notes('v1.6.1')]))
	await sync.syncApp('notes')
	expect((await stored('notes'))!.facts.release?.tag).toBe('v1.6.1')
})

test('concurrent syncs of different apps each publish their own file', async () => {
	const answers: Record<string, unknown[]> = {
		'neocloud-notes': [notes('v1.6.1')],
		'neocloud-todos': [item('neocloud-todos', 'todos', 'v0.1.1')],
		'neocloud-agents': [item('neocloud-agents', 'agents', 'v0.1.0-preview.1')],
		'neocloud-dns': [],
		'neocloud-calculator': [item('neocloud-calculator', 'calculator', 'v1.2.0')],
	}
	mock(async (call, n) => {
		await sleep(5 * (6 - n)) // answer in the reverse of the order asked
		const repo = /repos\/flying-dice\/([^/]+)\//.exec(call.url)![1]!
		return json(answers[repo])
	})
	const slugs = ['notes', 'todos', 'agents', 'dns', 'calculator']
	const outcomes = await Promise.all(slugs.map((slug) => sync.syncApp(slug)))
	expect(outcomes).toEqual(Array(5).fill('updated'))
	expect((await readdir(DIR)).sort()).toEqual(slugs.map((s) => `${s}.json`).sort())
	const tags = await Promise.all(slugs.map(async (s) => [s, (await stored(s))!.facts.release?.tag ?? null] as const))
	expect(Object.fromEntries(tags)).toEqual({ notes: 'v1.6.1', todos: 'v0.1.1', agents: 'v0.1.0-preview.1', dns: null, calculator: 'v1.2.0' })
})

test('a run that fails after another run published cannot put its older snapshot back', async () => {
	mock(() => json([notes('v1.5.0')]))
	await sync.syncApp('notes') // the warm cache both runs start from
	await sleep(5)
	let release: (r: Response) => void = () => {}
	const slow = new Promise<Response>((resolve) => (release = resolve))
	// run A asks first and is slow; run B asks second and answers at once with a new release
	let n = 0
	mock(() => (++n === 1 ? slow : json([notes('v1.6.1'), notes('v1.5.0')])))
	const a = sync.syncApp('notes')
	await sleep(5)
	expect(await sync.syncApp('notes')).toBe('updated')
	release(json({ message: 'rate limited' }, 403))
	expect(await a).toBe('kept-after-error')
	expect((await stored('notes'))!.facts.release?.tag).toBe('v1.6.1')
})

test('a slower run that succeeds with older facts does not overwrite a newer publication', async () => {
	mock(() => json([notes('v1.5.0')]))
	await sync.syncApp('notes')
	await sleep(5)
	let release: (r: Response) => void = () => {}
	const slow = new Promise<Response>((resolve) => (release = resolve))
	let n = 0
	mock(() => (++n === 1 ? slow : json([notes('v1.6.1')])))
	const a = sync.syncApp('notes')
	await sleep(5)
	expect(await sync.syncApp('notes')).toBe('updated')
	release(json([notes('v1.5.0')]))
	expect(await a).toBe('superseded')
	expect((await stored('notes'))!.facts.release?.tag).toBe('v1.6.1')
})

test('the earlier single-file cache is carried over, never over a per-app file, and an offline run keeps it', async () => {
	const entry = (tag: string) => ({ checkedAt: '2026-12-09T00:00:00.000Z', facts: { release: { tag, version: tag.slice(1), prerelease: false, size: 9, publishedAt: null }, newerPreview: null } })
	await mkdir(DIR, { recursive: true })
	await writeFile(path.join(ROOT, 'generated', 'app-releases.json'), JSON.stringify({ version: 1, apps: { notes: entry('v1.4.0'), todos: entry('v0.1.0'), nonsense: entry('v9.9.9') } }))
	// todos already has its own, newer file: the old aggregate must not replace it
	await writeFile(fileOf('todos'), JSON.stringify({ version: 1, slug: 'todos', ...entry('v0.1.1') }))
	expect(await sync.migrateLegacy()).toBe(1)
	expect((await readdir(DIR)).sort()).toEqual(['notes.json', 'todos.json'])
	expect((await stored('notes'))!.facts.release?.tag).toBe('v1.4.0')
	expect((await stored('todos'))!.facts.release?.tag).toBe('v0.1.1')
	expect((await readdir(path.join(ROOT, 'generated'))).includes('app-releases.json')).toBe(false)
	// offline afterwards: nothing is lost
	mock(() => new Error('offline'))
	expect(await sync.syncApp('notes')).toBe('kept-after-error')
	expect((await stored('notes'))!.facts.release?.tag).toBe('v1.4.0')
})

test('an envelope is only valid for its own app', async () => {
	mock(() => json([notes('v1.6.1')]))
	await sync.syncApp('notes')
	const content = JSON.parse(await raw('notes'))
	const notesApp = APPS.find((a) => a.slug === 'notes')!
	expect(parseAppReleaseEnvelope(content, notesApp)).not.toBeNull()
	expect(parseAppReleaseEnvelope(content, APPS.find((a) => a.slug === 'todos')!)).toBeNull()
	expect(parseAppReleaseEnvelope({ ...content, checkedAt: 'never' }, notesApp)).toBeNull()
	expect(parseAppReleaseEnvelope({ ...content, version: 2 }, notesApp)).toBeNull()
	expect(parseAppReleaseEnvelope(null, notesApp)).toBeNull()
})
