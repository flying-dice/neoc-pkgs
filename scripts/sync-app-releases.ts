/**
 * Fetch which release of each curated neocloud app can be installed, into the site.
 *
 *   bun scripts/sync-app-releases.ts [--force] [--strict] [--dry-run]
 *
 * The browser does not read GitHub's release API (rate limits, no credentials), so this runs at the start of `dev`
 * and `build`: for each app in `APPS`, one `GET /repos/flying-dice/<repo>/releases?per_page=100` (the public list, drafts
 * excluded by GitHub and again here). The rules for which release counts are pure functions in `src/lib/app-releases.ts`,
 * tested in `tests/app-releases.test.ts`: not a draft, a plain `vX.Y.Z[-pre]` tag, and the exact uploaded, non-empty asset
 * `<slug>-<version>.tar.gz` whose GitHub URLs are the canonical ones for the fixed repository. The newest stable release
 * wins, else the newest preview.
 *
 * Output (git-ignored, bundled): one file per app, `src/generated/app-releases/<slug>.json`, holding the facts and the time
 * GitHub answered. Like the README cache, an app is published on its own, atomically (a process-unique temp file, then a
 * rename), and only after its API answer is a definite success. A failed request, a fresh entry and a skipped app never
 * write anything, so a run can never replace another run's good entry with a stale snapshot. On top of that, a run that
 * started before a newer entry for the same app was published skips its write; that read-then-rename comparison is
 * best-effort, not a lock, and the safety rests on the per-app atomic publish.
 *
 * Failure policy mirrors `sync-health.ts`: a definite answer (a list, even an empty or unusable one, or a 404 for the
 * repository) replaces the entry, so "no package" is a recorded fact; anything transient (network, timeout, 5xx, rate
 * limit, an unreadable body) leaves the stored file alone, and with none stored the app stays "unknown", never "no
 * package". The exit code is 0 either way so offline builds work from the previous output; `--strict` exits 1 if any
 * app could not be brought up to date. `--force` skips the freshness window (`APP_RELEASE_SYNC_TTL_MIN`, default 15
 * minutes, so restarting `dev` does not spend the rate limit); `--dry-run` writes nothing.
 *
 * The earlier single-file cache (`src/generated/app-releases.json`) is migrated once: its valid entries are written as
 * per-app files where none exists yet (never over one), then it is removed.
 *
 * `GH_TOKEN` / `GITHUB_TOKEN` is optional (anonymous works for public repositories) and is sent to api.github.com only.
 * A token GitHub refuses (401) is dropped for one anonymous retry. Nothing is downloaded from a release.
 */

import { randomUUID } from 'node:crypto'
import { link, mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { parseAppReleaseCache, parseAppReleaseEnvelope, selectAppRelease, type AppReleaseEnvelope } from '../src/lib/app-releases.ts'
import { APPS } from '../src/lib/data/apps.ts'
import { OWNER } from '../src/lib/data/packages.ts'

const ROOT = path.resolve(import.meta.dirname, '..')
// overridable so the regression tests write to a temporary directory
const DIR = process.env.APP_RELEASES_DIR ?? path.join(ROOT, 'src', 'generated', 'app-releases')
const LEGACY = path.join(DIR, '..', 'app-releases.json')
const CONCURRENCY = 4
const TIMEOUT_MS = 20_000
const FRESH_MS = Number(process.env.APP_RELEASE_SYNC_TTL_MIN ?? 15) * 60_000

const args = new Set(process.argv.slice(2))
const force = args.has('--force')
const strict = args.has('--strict')
const dryRun = args.has('--dry-run')
const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN || ''

export type Outcome = 'updated' | 'unchanged' | 'skipped' | 'superseded' | 'kept-after-error'

class Transient extends Error {}

const log = (msg: string) => console.log(`[apps] ${msg}`)
const fileFor = (slug: string) => path.join(DIR, `${slug}.json`)

/** the stored envelope of `slug` when its file is present and valid; anything else counts as no cache */
export async function readStored(slug: string): Promise<AppReleaseEnvelope | null> {
	const app = APPS.find((a) => a.slug === slug)
	if (!app) return null
	try {
		return parseAppReleaseEnvelope(JSON.parse(await readFile(fileFor(slug), 'utf8')), app)
	} catch {
		return null
	}
}

async function writeTemp(file: string, data: string): Promise<string> {
	await mkdir(path.dirname(file), { recursive: true })
	const tmp = `${file}.tmp-${process.pid}-${randomUUID()}`
	try {
		await writeFile(tmp, data)
	} catch (err) {
		await rm(tmp, { force: true })
		throw err
	}
	return tmp
}

/** replace `file` in one step; Windows can refuse while a reader has it open, so retry briefly */
async function publish(file: string, data: string) {
	const tmp = await writeTemp(file, data)
	try {
		for (let attempt = 0; ; attempt++) {
			try {
				await rename(tmp, file)
				return
			} catch (err) {
				const code = (err as NodeJS.ErrnoException).code
				if (attempt >= 5 || (code !== 'EPERM' && code !== 'EBUSY' && code !== 'EACCES')) throw err
				await new Promise((resolve) => setTimeout(resolve, 20 * (attempt + 1)))
			}
		}
	} catch (err) {
		await rm(tmp, { force: true })
		throw err
	}
}

/** create `file` only if it does not exist (a hard link is atomic and fails if the target is there) */
async function publishIfAbsent(file: string, data: string): Promise<boolean> {
	const tmp = await writeTemp(file, data)
	try {
		await link(tmp, file)
		return true
	} catch (err) {
		if ((err as NodeJS.ErrnoException).code === 'EEXIST') return false
		throw err
	} finally {
		await rm(tmp, { force: true })
	}
}

const serialise = (envelope: AppReleaseEnvelope) => `${JSON.stringify(envelope, null, '\t')}\n`

/** the repository's public release list; `null` only for a definite 404 */
async function releaseList(repo: string): Promise<unknown | null> {
	const url = `https://api.github.com/repos/${OWNER}/${repo}/releases?per_page=100`
	const base: Record<string, string> = { accept: 'application/vnd.github+json', 'user-agent': 'neoc-pkgs-sync', 'x-github-api-version': '2022-11-28' }
	const get = async (withToken: boolean) => {
		try {
			return await fetch(url, {
				headers: withToken ? { ...base, authorization: `Bearer ${token}` } : base,
				signal: AbortSignal.timeout(TIMEOUT_MS),
			})
		} catch (err) {
			throw new Transient(`api unreachable (${(err as Error).message})`)
		}
	}
	let res = await get(Boolean(token))
	if (res.status === 401 && token) {
		await res.body?.cancel()
		res = await get(false)
	}
	if (res.status === 404) {
		await res.body?.cancel()
		return null
	}
	if (!res.ok) {
		await res.body?.cancel()
		throw new Transient(`api answered ${res.status}`)
	}
	try {
		return await res.json()
	} catch {
		throw new Transient('api sent unreadable JSON')
	}
}

export async function syncApp(slug: string): Promise<Outcome> {
	const app = APPS.find((a) => a.slug === slug)!
	const current = await readStored(slug)
	const checkedAt = Date.parse(current?.checkedAt ?? '')
	if (!force && current && Number.isFinite(checkedAt) && Date.now() - checkedAt < FRESH_MS) return 'skipped'

	const started = Date.now()
	const keep = (why: string): Outcome => {
		log(`${slug}: ${why}; keeping ${current ? 'the previous answer' : 'nothing (status unknown)'}`)
		return 'kept-after-error'
	}

	let list: unknown | null
	try {
		list = await releaseList(app.repo)
	} catch (err) {
		if (!(err instanceof Transient)) throw err
		return keep(err.message)
	}

	// a 404 for the repository is a definite "nothing to install"; a body that is not a list is a failed read
	const facts = list === null ? { release: null, newerPreview: null } : selectAppRelease(list, app)
	if (!facts) return keep('the release list was not a list')

	// the answer is definite. Another run of the same app may have published while this request was out: if its entry
	// is newer than this run's start, leave it. This read-then-rename comparison is best-effort (it is not a lock, and
	// two runs can still race inside the gap); what keeps data safe is the per-app atomic publish above, since a
	// failed, fresh or other-app run never writes, and two successful answers are each valid facts
	const now = await readStored(slug)
	if (now && Date.parse(now.checkedAt) > started) return 'superseded'

	const changed = JSON.stringify(now?.facts) !== JSON.stringify(facts)
	if (!dryRun) await publish(fileFor(slug), serialise({ version: 1, slug, checkedAt: new Date().toISOString(), facts }))
	return changed ? 'updated' : 'unchanged'
}

/** carry the old aggregate cache over to per-app files, never over an existing file, then retire it */
export async function migrateLegacy(): Promise<number> {
	let raw: unknown
	try {
		raw = JSON.parse(await readFile(LEGACY, 'utf8'))
	} catch {
		return 0
	}
	if (dryRun) return 0
	const old = parseAppReleaseCache(raw, APPS)
	let moved = 0
	for (const [slug, entry] of Object.entries(old.apps)) {
		const envelope: AppReleaseEnvelope = { version: 1, slug, checkedAt: entry.checkedAt, facts: entry.facts }
		if (await publishIfAbsent(fileFor(slug), serialise(envelope))) moved++
	}
	await rm(LEGACY, { force: true })
	return moved
}

async function main() {
	const migrated = await migrateLegacy()
	if (migrated) log(`carried ${migrated} entries over from the earlier single-file cache`)

	const slugs = APPS.map((a) => a.slug)
	const outcomes = new Map<string, Outcome>()
	const queue = [...slugs]
	const worker = async () => {
		for (let slug = queue.shift(); slug; slug = queue.shift()) {
			try {
				outcomes.set(slug, await syncApp(slug))
			} catch (err) {
				log(`${slug}: unexpected ${(err as Error).message}; keeping what is there`)
				outcomes.set(slug, 'kept-after-error')
			}
		}
	}
	await Promise.all(Array.from({ length: CONCURRENCY }, worker))

	// an app that left the catalogue leaves no file behind; only <name>.json files are considered, never temp files
	if (!dryRun) {
		let files: string[] = []
		try {
			files = await readdir(DIR)
		} catch {}
		for (const file of files) if (file.endsWith('.json') && !slugs.includes(file.slice(0, -'.json'.length))) await rm(path.join(DIR, file), { force: true })
	}

	const stored = (await Promise.all(slugs.map(readStored))).filter((e): e is AppReleaseEnvelope => e !== null)
	const count = (o: Outcome) => [...outcomes.values()].filter((v) => v === o).length
	log(
		`${slugs.length} apps: ${count('updated')} updated, ${count('unchanged')} unchanged, ${count('skipped')} fresh, ${count('superseded')} superseded, ${count('kept-after-error')} kept after error; ${stored.length} answered, ${stored.filter((e) => e.facts.release).length} with an installable archive${dryRun ? ' (dry run)' : ''}`,
	)
	if (strict && count('kept-after-error') > 0) process.exit(1)
}

if (import.meta.main) await main()
