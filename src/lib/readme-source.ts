/**
 * Where each package's README comes from, and the rules a downloaded README must pass.
 * Pure functions shared by `scripts/sync-readme.ts` and the page; no I/O here.
 *
 * Source names come only from the curated catalogues, never from a document: a native module's or an app's
 * repository under `flying-dice` (given as its name), or one of the allowlisted upstream repositories of the
 * source Luau packages (given as a `ReadmeSource` that must equal a curated entry exactly).
 */

import { APPS } from './data/apps.ts'
import { LUAU_PACKAGES, type UpstreamRepo } from './data/luau.ts'
import { OWNER, PACKAGES } from './data/packages.ts'

/** the default branch of every curated `flying-dice` repository, verified for each */
export const BRANCH = 'main'
export const README_FILE = 'README.md'
/** a README over this is refused whole, never truncated (the largest real one is about 26 KB) */
export const MAX_README_BYTES = 512 * 1024
/** the only host a README is ever downloaded from */
export const RAW_HOST = 'raw.githubusercontent.com'

const REPO = /^[A-Za-z0-9._-]+$/

/** One README's identity: the repository, the ref it is read at (also what its relative links resolve against) and the file. */
export interface ReadmeSource {
	owner: string
	repo: string
	ref: string
	file: string
}

/** a `flying-dice` repository by name (its README on `main`), or an allowlisted upstream source */
export type ReadmeRef = string | ReadmeSource

/** the curated READMEs of the source Luau packages (mostly outside `flying-dice`): the one allowlist, derived from them */
export const UPSTREAM_SOURCES: readonly ReadmeSource[] = LUAU_PACKAGES.map((p) => ({ owner: p.source.owner, repo: p.source.repo, ref: p.source.ref, file: README_FILE }))

/**
 * The README source for `ref`, or null when it is not one. A name is a `flying-dice` repository, as it always was
 * (so is the object that name resolves to, which makes this idempotent); any other object is accepted only when it
 * equals an allowlisted upstream exactly, and the curated copy is returned.
 */
export function resolveSource(ref: ReadmeRef): ReadmeSource | null {
	if (typeof ref === 'string') return REPO.test(ref) ? { owner: OWNER, repo: ref, ref: BRANCH, file: README_FILE } : null
	if (ref.owner === OWNER) return REPO.test(ref.repo) && ref.ref === BRANCH && ref.file === README_FILE ? { owner: OWNER, repo: ref.repo, ref: BRANCH, file: README_FILE } : null
	return UPSTREAM_SOURCES.find((s) => s.owner === ref.owner && s.repo === ref.repo && s.ref === ref.ref && s.file === ref.file) ?? null
}

/**
 * The cache key of a README (its file stem in `src/generated/readmes`). A `flying-dice` repository keeps its bare name,
 * exactly as before (its ref is the fixed `main`); every other owner is namespaced `owner@repo@<encoded ref>`, so a
 * cache written for one ref is never read as another's. A GitHub repository name cannot contain `@`, so a namespaced
 * key can never equal a bare one, whatever either list holds.
 */
export function readmeKey(source: ReadmeSource): string {
	return source.owner === OWNER ? source.repo : `${source.owner}@${source.repo}@${encodeURIComponent(source.ref)}`
}

/** every README the site syncs and shows, deduplicated by key: the native modules, the neocloud apps, the source Luau packages' upstreams */
export function curatedReadmeSources(): ReadmeSource[] {
	const sources = [...PACKAGES.map((p) => p.repo), ...APPS.map((a) => a.repo), ...UPSTREAM_SOURCES].map((ref) => resolveSource(ref)).filter((s): s is ReadmeSource => s !== null)
	return [...new Map(sources.map((s) => [readmeKey(s), s])).values()]
}

/** the files in the cache directory to remove: `<name>.json` files whose name is no curated key (temp files and anything else are never listed) */
export function staleCacheFiles(files: readonly string[], keys: readonly string[]): string[] {
	return files.filter((file) => file.endsWith('.json') && !keys.includes(file.slice(0, -'.json'.length)))
}

/** the one URL a README is downloaded from: always https on the raw-content host, no credentials, query or fragment */
export function readmeRawUrl(ref: ReadmeRef): string | null {
	const source = resolveSource(ref)
	if (!source) return null
	const url = `https://${RAW_HOST}/${source.owner}/${source.repo}/${source.ref}/${source.file}`
	return isReadmeRawUrl(url, source) ? url : null
}

/** the hostname guard: `url` is exactly the raw-content URL of `source`, on the expected host */
export function isReadmeRawUrl(url: string, source: ReadmeSource): boolean {
	try {
		const u = new URL(url)
		return (
			u.protocol === 'https:' &&
			u.hostname === RAW_HOST &&
			u.port === '' &&
			!u.username &&
			!u.password &&
			!u.search &&
			!u.hash &&
			u.pathname === `/${source.owner}/${source.repo}/${source.ref}/${source.file}`
		)
	} catch {
		return false
	}
}

/** where relative links and images resolve from: the blob root on github.com and the raw root, both ending in `/` */
export function readmeRoots(source: ReadmeSource): { blob: string; raw: string } {
	return { blob: `https://github.com/${source.owner}/${source.repo}/blob/${source.ref}/`, raw: `https://${RAW_HOST}/${source.owner}/${source.repo}/${source.ref}/` }
}

/** the allowlisted README source of a source Luau package's upstream (null if it is not on the allowlist) */
export const upstreamReadme = (repo: UpstreamRepo): ReadmeSource | null => resolveSource({ ...repo, file: README_FILE })

/** the README on GitHub: the "View on GitHub" link, and the base every relative link resolves against; null for an unknown source */
export function readmeBlobUrl(ref: ReadmeRef): string | null {
	const source = resolveSource(ref)
	return source ? `${readmeRoots(source).blob}${source.file}` : null
}

/**
 * One README's cache entry: the validated Markdown, its ETag and when GitHub last answered, in one JSON file
 * (`src/generated/readmes/<key>.json`, the key from `readmeKey`), so the three can never disagree after an interrupted sync.
 */
export interface CachedReadme {
	version: 1
	/** the cache key (`readmeKey`): a bare `flying-dice` repository name, or `owner@repo` */
	repo: string
	text: string
	etag?: string
	/** ISO time of the last definite answer from GitHub */
	checkedAt: string
}

/** The cache entry for `repo` (a cache key), or null unless `raw` is structurally valid, for that key, and holds a valid README. */
export function parseCachedReadme(raw: unknown, repo: string): CachedReadme | null {
	if (typeof raw !== 'object' || raw === null) return null
	const r = raw as Record<string, unknown>
	if (r.version !== 1 || r.repo !== repo || typeof r.text !== 'string' || typeof r.checkedAt !== 'string') return null
	if (r.etag !== undefined && (typeof r.etag !== 'string' || r.etag.length > 200)) return null
	if (!readmeText(new TextEncoder().encode(r.text)).ok) return null
	return { version: 1, repo, text: r.text, ...(typeof r.etag === 'string' ? { etag: r.etag } : {}), checkedAt: r.checkedAt }
}

/** The cache entry for `key` from a cache file's text; null for text that is not JSON as much as for JSON that is not a valid entry. */
export function parseCacheFile(text: string, key: string): CachedReadme | null {
	try {
		return parseCachedReadme(JSON.parse(text), key)
	} catch {
		return null
	}
}

export class TooLarge extends Error {}

/** Read a response body, throwing `TooLarge` once it passes `max` bytes instead of keeping a partial document. */
export async function readBounded(res: Response, max = MAX_README_BYTES): Promise<Uint8Array> {
	const declared = Number(res.headers.get('content-length'))
	if (Number.isFinite(declared) && declared > max) {
		await res.body?.cancel()
		throw new TooLarge(`declares ${declared} bytes, the limit is ${max}`)
	}
	if (!res.body) return new Uint8Array()
	const chunks: Uint8Array[] = []
	let size = 0
	const reader = res.body.getReader()
	for (;;) {
		const { done, value } = await reader.read()
		if (done) break
		size += value.length
		if (size > max) {
			await reader.cancel()
			throw new TooLarge(`passed ${max} bytes`)
		}
		chunks.push(value)
	}
	const out = new Uint8Array(size)
	let at = 0
	for (const chunk of chunks) {
		out.set(chunk, at)
		at += chunk.length
	}
	return out
}

/** The README text, or the reason these bytes are not one: not UTF-8, binary, empty, or over the limit. */
export function readmeText(bytes: Uint8Array): { ok: true; text: string } | { ok: false; reason: string } {
	if (bytes.length > MAX_README_BYTES) return { ok: false, reason: `${bytes.length} bytes, the limit is ${MAX_README_BYTES}` }
	let text: string
	try {
		text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
	} catch {
		return { ok: false, reason: 'not valid UTF-8' }
	}
	if (text.includes('\0')) return { ok: false, reason: 'contains NUL bytes' }
	if (text.trim() === '') return { ok: false, reason: 'empty' }
	return { ok: true, text }
}
