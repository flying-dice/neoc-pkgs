/**
 * Fetch each curated module's default-branch README into the site.
 *
 *   bun scripts/sync-readme.ts [--force] [--strict] [--dry-run]
 *
 * The package page and the app page render the README inline. GitHub's API refuses the browser, so this runs at the
 * start of `dev` and `build`: for each repo in `PACKAGES` and `APPS` (the native modules and the neocloud apps) it downloads
 * `https://raw.githubusercontent.com/flying-dice/<repo>/main/README.md`, and for each source Luau package in
 * `LUAU_PACKAGES` the same file of its one curated upstream repository at its curated ref (the allowlist: nothing
 * else is ever fetched; no token, no API, no URL taken from a document), checks it (UTF-8, text, at most 512 KiB;
 * larger is refused whole, never truncated) and writes it to `src/generated/readmes/<key>.json` (git-ignored; the
 * key is the bare repo name under flying-dice, `owner@repo` for an upstream): one file per README holding the Markdown, its
 * ETag and the time GitHub last answered, replaced atomically, so the three cannot disagree after an interrupted
 * run and concurrent builds never touch each other's files. Older `.md` / manifest output is ignored.
 * Warm builds: the freshness window (`README_SYNC_TTL_MIN`, default 60) is measured from the most recent full
 * response stored on disk; within it a repo costs no request, after it a conditional request (`If-None-Match`)
 * costs a 304 and no download. A 304 writes nothing, so later builds keep revalidating by ETag until a 200.
 *
 * Failure policy mirrors `sync-health.ts`: a definite 404 removes that README; anything transient
 * (network, 5xx, rate limit) or a document that fails the checks keeps what is already there. The exit
 * code is 0 either way so offline builds work from the previous output; `--strict` exits 1 if any repo
 * could not be brought up to date.
 */

import { randomUUID } from 'node:crypto'
import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import {
	curatedReadmeSources,
	isReadmeRawUrl,
	parseCacheFile,
	readBounded,
	readmeKey,
	readmeRawUrl,
	readmeText,
	resolveSource,
	staleCacheFiles,
	TooLarge,
	type CachedReadme,
	type ReadmeRef,
} from '../src/lib/readme-source.ts'

const ROOT = path.resolve(import.meta.dirname, '..')
const DIR = path.join(ROOT, 'src', 'generated', 'readmes')
const CONCURRENCY = 4
const TIMEOUT_MS = 20_000
const FRESH_MS = Number(process.env.README_SYNC_TTL_MIN ?? 60) * 60_000

const args = new Set(process.argv.slice(2))
const force = args.has('--force')
const strict = args.has('--strict')
const dryRun = args.has('--dry-run')

export type Outcome = 'updated' | 'unchanged' | 'removed' | 'skipped' | 'kept-after-error'

const log = (msg: string) => console.log(`[readme] ${msg}`)
const fileFor = (key: string) => path.join(DIR, `${key}.json`)

/** the cached README of `repo` when its file is present and valid; anything else counts as no cache */
async function readCached(repo: string): Promise<CachedReadme | null> {
	try {
		return parseCacheFile(await readFile(fileFor(repo), 'utf8'), repo)
	} catch {
		return null
	}
}

/** write through a temp file that is this process's alone, then replace the target in one step */
async function writeAtomic(file: string, data: string) {
	await mkdir(path.dirname(file), { recursive: true })
	const tmp = `${file}.tmp-${process.pid}-${randomUUID()}`
	try {
		await writeFile(tmp, data)
		await rename(tmp, file)
	} catch (err) {
		await rm(tmp, { force: true })
		throw err
	}
}

async function store(entry: CachedReadme) {
	if (!dryRun) await writeAtomic(fileFor(entry.repo), `${JSON.stringify(entry)}\n`)
}

/** bring one README up to date; `ref` is a flying-dice repository name or an allowlisted upstream source */
export async function syncRepo(ref: ReadmeRef): Promise<Outcome> {
	const source = resolveSource(ref)
	if (!source) return 'kept-after-error'
	const repo = readmeKey(source)
	const current = await readCached(repo)
	const checkedAt = Date.parse(current?.checkedAt ?? '')
	if (!force && current && Number.isFinite(checkedAt) && Date.now() - checkedAt < FRESH_MS) return 'skipped'

	const url = readmeRawUrl(source)
	// the hostname guard, once more at the point of the request
	if (!url || !isReadmeRawUrl(url, source)) return 'kept-after-error'
	const keep = (why: string): Outcome => {
		log(`${repo}: ${why}; keeping ${current ? 'the previous README' : 'nothing'}`)
		return 'kept-after-error'
	}

	let res: Response
	try {
		// no credentials; the URL is built from the catalogue and a redirect is not followed
		res = await fetch(url, {
			redirect: 'error',
			headers: { 'user-agent': 'neoc-pkgs-sync', ...(current?.etag ? { 'if-none-match': current.etag } : {}) },
			signal: AbortSignal.timeout(TIMEOUT_MS),
		})
	} catch (err) {
		return keep(`unreachable (${(err as Error).message})`)
	}

	if (res.status === 304 && current) {
		// read-only on purpose: re-publishing the envelope read before the request could overwrite a fresher
		// concurrent 200, or recreate a file a concurrent 404 removed
		await res.body?.cancel()
		return 'unchanged'
	}
	if (res.status === 404) {
		// the only definite "gone": this repo's own cache file goes, nothing else
		await res.body?.cancel()
		if (!current) return 'unchanged'
		if (!dryRun) await rm(fileFor(repo), { force: true })
		return 'removed'
	}
	if (!res.ok) {
		await res.body?.cancel()
		return keep(`answered ${res.status}`)
	}

	let bytes: Uint8Array
	try {
		bytes = await readBounded(res)
	} catch (err) {
		return keep(err instanceof TooLarge ? `too large (${err.message})` : `body failed (${(err as Error).message})`)
	}
	const parsed = readmeText(bytes)
	if (!parsed.ok) return keep(`rejected (${parsed.reason})`)

	const etag = res.headers.get('etag') ?? undefined
	await store({ version: 1, repo, text: parsed.text, ...(etag ? { etag } : {}), checkedAt: new Date().toISOString() })
	return current?.text === parsed.text ? 'unchanged' : 'updated'
}

async function main() {
	// the curated lists: the native modules and the neocloud apps (by name under flying-dice), and the source Luau packages' upstreams
	const byKey = new Map(curatedReadmeSources().map((s) => [readmeKey(s), s]))
	const repos = [...byKey.keys()]

	const outcomes = new Map<string, Outcome>()
	const queue = [...repos]
	const worker = async () => {
		for (let repo = queue.shift(); repo; repo = queue.shift()) {
			try {
				outcomes.set(repo, await syncRepo(byKey.get(repo)!))
			} catch (err) {
				log(`${repo}: unexpected ${(err as Error).message}; keeping what is there`)
				outcomes.set(repo, 'kept-after-error')
			}
		}
	}
	await Promise.all(Array.from({ length: CONCURRENCY }, worker))

	// a repo that left the catalogue leaves no cache behind; only <name>.json files are ever considered, so
	// another build's temp files and older .md / manifest output are not touched
	if (!dryRun) {
		let files: string[] = []
		try {
			files = await readdir(DIR)
		} catch {}
		for (const file of staleCacheFiles(files, repos)) await rm(path.join(DIR, file), { force: true })
	}

	const count = (o: Outcome) => [...outcomes.values()].filter((v) => v === o).length
	const available = (await Promise.all(repos.map(readCached))).filter(Boolean).length
	log(
		`${repos.length} repos: ${count('updated')} updated, ${count('unchanged')} unchanged, ${count('skipped')} fresh, ${count('removed')} removed, ${count('kept-after-error')} kept after error; ${available} READMEs available${dryRun ? ' (dry run)' : ''}`,
	)
	if (strict && count('kept-after-error') > 0) process.exit(1)
}

if (import.meta.main) await main()
