/**
 * Fetch each curated module's latest-release health document into the site.
 *
 *   bun scripts/sync-health.ts [--force] [--strict] [--dry-run]
 *
 * GitHub serves release downloads with no CORS header, so a browser cannot read
 * them. This runs at the start of `dev` and `build`: for each repo it reads
 * `releases/latest`, checks the API's state, type, size and SHA-256 for the one
 * `neoc-health-v1.json` asset, downloads it from its canonical repo/tag URL,
 * verifies it, parses it against the contract, and writes the validated report
 * to `src/generated/health.json` (git-ignored). Nothing else is written.
 *
 * Failure policy: a definite answer from GitHub (no release, or a release with
 * no usable health asset) removes that repo's report; anything transient
 * (network, 5xx, rate limit) or a document that fails validation keeps what is
 * already there. The exit code is 0 either way, so offline builds work from the
 * previous output; `--strict` exits 1 if any repo could not be brought up to date.
 *
 * `GH_TOKEN` / `GITHUB_TOKEN` is optional and is sent to api.github.com only,
 * never to a download URL or its CDN redirect.
 */

import { createHash } from 'node:crypto'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { healthAssetUrl, isTag, parseHealthBytes, selectRelease, type HealthRelease, type HealthReport } from '../src/lib/health-contract.ts'
import { OWNER, PACKAGES } from '../src/lib/data/packages.ts'
import { verifyPackages } from '../src/lib/health-view.ts'

const ROOT = path.resolve(import.meta.dirname, '..')
const MANIFEST = path.join(ROOT, 'src', 'generated', 'health.json')
const LEGACY_DIR = path.join(ROOT, 'public', 'health')
const CONCURRENCY = 4
const TIMEOUT_MS = 20_000
const FRESH_MS = Number(process.env.HEALTH_SYNC_TTL_MIN ?? 15) * 60_000

const args = new Set(process.argv.slice(2))
const force = args.has('--force')
const strict = args.has('--strict')
const dryRun = args.has('--dry-run')
const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN || ''

interface Entry {
	/** the release tag the report belongs to */
	tag: string
	/** SHA-256 of the asset the report was parsed from */
	sha256: string
	report: HealthReport
}

export interface Manifest {
	version: 2
	repos: Record<string, Entry>
	/** repo -> when GitHub last gave a definite answer, so restarts do not spend the rate limit */
	checked: Record<string, string>
}

export type Outcome = 'updated' | 'unchanged' | 'removed' | 'skipped' | 'kept-after-error'

class Transient extends Error {}
class Invalid extends Error {}

const sha256 = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex')
const log = (msg: string) => console.log(`[health] ${msg}`)

async function readManifest(): Promise<Manifest> {
	const empty: Manifest = { version: 2, repos: {}, checked: {} }
	try {
		const raw = JSON.parse(await readFile(MANIFEST, 'utf8')) as Partial<Manifest>
		if (raw.version !== 2 || typeof raw.repos !== 'object' || !raw.repos) return empty
		const known = new Map(PACKAGES.map((p) => [p.repo, `${OWNER}/${p.repo}`]))
		const repos: Manifest['repos'] = {}
		for (const [repo, entry] of Object.entries(raw.repos)) {
			const report = entry?.report
			if (!known.has(repo) || !isTag(entry?.tag) || !/^[0-9a-f]{64}$/.test(entry.sha256) || report?.repository !== known.get(repo) || report.version !== entry.tag) continue
			repos[repo] = entry
		}
		const checked = typeof raw.checked === 'object' && raw.checked ? raw.checked : {}
		return { version: 2, repos, checked }
	} catch {
		return empty
	}
}

async function writeAtomic(file: string, data: string) {
	await mkdir(path.dirname(file), { recursive: true })
	const tmp = `${file}.tmp-${process.pid}`
	await writeFile(tmp, data)
	await rename(tmp, file)
}

async function latestRelease(repo: string): Promise<unknown | null> {
	const headers: Record<string, string> = { accept: 'application/vnd.github+json', 'user-agent': 'neoc-pkgs-sync', 'x-github-api-version': '2022-11-28' }
	if (token) headers.authorization = `Bearer ${token}`
	let res: Response
	try {
		res = await fetch(`https://api.github.com/repos/${OWNER}/${repo}/releases/latest`, { headers, signal: AbortSignal.timeout(TIMEOUT_MS) })
	} catch (err) {
		throw new Transient(`api unreachable (${(err as Error).message})`)
	}
	if (res.status === 404) return null
	if (!res.ok) throw new Transient(`api answered ${res.status}`)
	try {
		return await res.json()
	} catch {
		throw new Transient('api sent unreadable JSON')
	}
}

/** Download the asset from its canonical URL, with no credentials, and verify it against the API's size and digest. */
async function download(repo: string, release: HealthRelease): Promise<Uint8Array> {
	const url = healthAssetUrl(OWNER, repo, release.tag)
	if (!url) throw new Invalid('no canonical url')
	let res: Response
	try {
		// deliberately no headers: the redirect leaves github.com for a signed CDN URL
		res = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(TIMEOUT_MS) })
	} catch (err) {
		throw new Transient(`download failed (${(err as Error).message})`)
	}
	if (res.status === 404) throw new Invalid('asset is listed but not downloadable (404)')
	if (!res.ok) throw new Transient(`download answered ${res.status}`)
	let bytes: Uint8Array
	try {
		bytes = new Uint8Array(await res.arrayBuffer())
	} catch (err) {
		throw new Transient(`body failed (${(err as Error).message})`)
	}
	if (bytes.length !== release.asset.size) throw new Invalid(`${bytes.length} bytes, API said ${release.asset.size}`)
	if (sha256(bytes) !== release.asset.sha256) throw new Invalid('does not match its API digest')
	return bytes
}

export async function syncRepo(repo: string, manifest: Manifest): Promise<Outcome> {
	const entry = PACKAGES.find((p) => p.repo === repo)!
	const current = manifest.repos[repo]
	const checkedAt = Date.parse(manifest.checked[repo] ?? '')
	if (!force && Number.isFinite(checkedAt) && Date.now() - checkedAt < FRESH_MS) return 'skipped'

	let latest: unknown
	try {
		latest = await latestRelease(repo)
	} catch (err) {
		if (err instanceof Transient) {
			log(`${repo}: ${err.message}; keeping ${current?.tag ?? 'nothing'}`)
			return 'kept-after-error'
		}
		throw err
	}

	const release = selectRelease(latest)
	if (!release) {
		// a definite answer: the latest release carries no usable health asset, so show none
		manifest.checked[repo] = new Date().toISOString()
		if (!current) return 'unchanged'
		delete manifest.repos[repo]
		return 'removed'
	}

	if (current && current.tag === release.tag && current.sha256 === release.asset.sha256) {
		manifest.checked[repo] = new Date().toISOString()
		// same tag and health document, but the archives are checked against the assets uploaded now:
		// a pair that is confirmed gone must stop being advertised, not linger as offline success
		const pairs = verifyPackages(current.report, entry, release.assets)
		if (!pairs.ok) {
			log(`${repo}: ${release.tag}: ${pairs.reason}; dropping the report`)
			delete manifest.repos[repo]
			return 'removed'
		}
		return 'unchanged'
	}

	let report: HealthReport
	try {
		const bytes = await download(repo, release)
		const parsed = parseHealthBytes(bytes, { repository: `${OWNER}/${repo}`, version: release.tag })
		if (!parsed.ok) throw new Invalid(parsed.reason)
		// the listed archive/checksum pairs must carry the curated names and exist on the release itself
		const pairs = verifyPackages(parsed.value, entry, release.assets)
		if (!pairs.ok) throw new Invalid(pairs.reason)
		report = parsed.value
	} catch (err) {
		if (err instanceof Transient || err instanceof Invalid) {
			log(`${repo}: ${release.tag}: ${err.message}; keeping ${current?.tag ?? 'nothing'}`)
			return 'kept-after-error'
		}
		throw err
	}

	manifest.repos[repo] = { tag: release.tag, sha256: release.asset.sha256, report }
	manifest.checked[repo] = new Date().toISOString()
	return 'updated'
}

async function main() {
	const manifest = await readManifest()
	const repos = [...new Set(PACKAGES.map((p) => p.repo))]

	// repos no longer in the catalogue leave nothing behind (readManifest already dropped their reports)
	for (const repo of Object.keys(manifest.checked)) if (!repos.includes(repo)) delete manifest.checked[repo]

	const outcomes = new Map<string, Outcome>()
	const queue = [...repos]
	const worker = async () => {
		for (let repo = queue.shift(); repo; repo = queue.shift()) {
			try {
				outcomes.set(repo, await syncRepo(repo, manifest))
			} catch (err) {
				log(`${repo}: unexpected ${(err as Error).message}; keeping what is there`)
				outcomes.set(repo, 'kept-after-error')
			}
		}
	}
	await Promise.all(Array.from({ length: CONCURRENCY }, worker))

	if (!dryRun) {
		await writeAtomic(MANIFEST, `${JSON.stringify(manifest, null, '\t')}\n`)
		// the retired rolling-prerelease sync wrote same-origin SVGs here; none are served any more
		await rm(LEGACY_DIR, { recursive: true, force: true })
	}

	const count = (o: Outcome) => [...outcomes.values()].filter((v) => v === o).length
	log(
		`${repos.length} repos: ${count('updated')} updated, ${count('unchanged')} unchanged, ${count('skipped')} fresh, ${count('removed')} removed, ${count('kept-after-error')} kept after error; ${Object.keys(manifest.repos).length} reports available${dryRun ? ' (dry run)' : ''}`,
	)
	if (strict && count('kept-after-error') > 0) process.exit(1)
}

if (import.meta.main) await main()
