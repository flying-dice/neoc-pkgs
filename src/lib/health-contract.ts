/**
 * The module-health contract, as pure functions (no imports).
 *
 * Each module repository's regular, versioned package release carries one extra
 * asset, `neoc-health-v1.json`:
 *
 *   { schema: 1, repository: "owner/repo", version: "vX.Y.Z", commit: "<40 hex>",
 *     release_run_id, release_run_attempt,
 *     neoc, abi, spec,                       // optional: what the package was built and tested against
 *     packages: [{ target, archive, checksum }],
 *     ci: { run_id, run_number, attempt, commit, status, date, runtime, jobs, platforms } | null }
 *
 * GitHub serves release downloads with no CORS header, so a browser cannot read
 * them. `scripts/sync-health.ts` reads `releases/latest` and the asset at build
 * time, checks the API's state, type, size and SHA-256, and stores the document
 * in a generated, git-ignored manifest. The page parses it again with the same
 * function. Nothing here trusts the publisher: the repository and version must
 * equal what the site expects, the CI snapshot must be for the release commit,
 * every number is range-checked, every string is bounded, and every URL is
 * rebuilt from the fixed owner, repo and tag.
 *
 * `ci` is the legacy exact-commit snapshot shape. Unknown keys are ignored;
 * a malformed value anywhere rejects the document rather than guessing. The
 * one exception is `neoc`, `abi` and `spec`: older reports lack them, so a
 * missing or unreadable value is simply not shown (`null`), never guessed.
 */

export const HEALTH_ASSET = 'neoc-health-v1.json'
/** Larger than any real document by a wide margin; larger is refused unread. */
export const MAX_HEALTH_BYTES = 256 * 1024

const SLUG = /^[A-Za-z0-9._-]+$/
const REPOSITORY = /^([A-Za-z0-9._-]+)\/([A-Za-z0-9._-]+)$/
/** A regular release tag: `v`, then a plain semantic version with no pre-release or build part. */
const TAG = /^v(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$/
const COMMIT = /^[0-9a-f]{40}$/
const DIGEST = /^sha256:([0-9a-f]{64})$/
const TRIPLE = /^[a-z0-9_]+(?:-[a-z0-9_]+){2,3}$/
const ARCHIVE = /^neoc-[A-Za-z0-9._+-]{1,200}\.tar\.gz$/
const CHECKSUM = /^neoc-[A-Za-z0-9._+-]{1,200}\.tar\.gz\.sha256$/
const KEY = /^[A-Za-z0-9_]{1,64}$/
const STATUS = /^[a-z_]{1,24}$/
const RUNTIME = /^[A-Za-z0-9._+-]{1,32}$/
const LABEL = /^[A-Za-z0-9._+:@-]{1,64}$/
const FINGERPRINT = /^[0-9a-f]{64}$/
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/

const MAX_PACKAGES = 16
const MAX_PLATFORMS = 8
const MAX_JOBS = 64
const MAX_TIMINGS = 64

export interface Coverage {
	covered: number
	total: number
}

export interface Timing {
	operation: string
	/** microseconds */
	micros: number
}

export interface PlatformReport {
	/** `amd64`, `arm64`, ... as the CI names it */
	arch: string
	units: Coverage | null
	features: Coverage | null
	timings: Timing[]
	fingerprint: string | null
}

export interface JobResult {
	name: string
	status: string
}

export interface CiReport {
	runId: number
	runNumber: number
	attempt: number
	commit: string
	status: string
	date: string
	runtime: string
	jobs: JobResult[]
	platforms: PlatformReport[]
}

export interface PackageFile {
	target: string
	archive: string
	checksum: string
}

export interface HealthReport {
	repository: string
	/** `vX.Y.Z` */
	version: string
	commit: string
	releaseRunId: number
	releaseRunAttempt: number
	/** the neoc version the release was built and tested against, when the report says */
	neoc: string | null
	/** the native-module ABI version, when the report says */
	abi: string | null
	/** the unpacked package spec, when the report says */
	spec: string | null
	packages: PackageFile[]
	ci: CiReport | null
}

export interface Expected {
	/** `owner/repo`, from the curated catalogue */
	repository: string
	/** `vX.Y.Z`, when known (the sync knows the release tag; the page does not need to) */
	version?: string
}

/** What GitHub must say about the asset before it is downloaded. */
export interface HealthAssetInfo {
	size: number
	/** lower-case hex SHA-256 */
	sha256: string
}

export interface HealthRelease {
	tag: string
	asset: HealthAssetInfo
	/** every asset name of the release, as the API lists them */
	assets: string[]
}

export type Result<T> = { ok: true; value: T } | { ok: false; reason: string }

const ok = <T>(value: T): Result<T> => ({ ok: true, value })
const fail = (reason: string): Result<never> => ({ ok: false, reason })

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)
const own = (o: Obj, k: string): unknown => (Object.hasOwn(o, k) ? o[k] : undefined)
const posInt = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v > 0
const natInt = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0
/** Printable text of bounded length: nothing that could reshape a line, a table or a log. */
const text = (v: unknown, max: number): v is string => typeof v === 'string' && v.length > 0 && v.length <= max && !CONTROL.test(v)

export const isTag = (v: unknown): v is string => typeof v === 'string' && TAG.test(v)

/**
 * The regular package release in a `releases/latest` response, with the API's
 * size and digest for its one health asset, or `null`. The release must be
 * published, not a prerelease, tagged `vX.Y.Z`, and carry exactly one asset
 * named `neoc-health-v1.json` that is `uploaded`, `application/json`, of
 * plausible size, and has a SHA-256 digest.
 */
export function selectRelease(release: unknown): HealthRelease | null {
	if (!isObj(release)) return null
	if (!isTag(release.tag_name) || release.draft !== false || release.prerelease !== false) return null
	if (!Array.isArray(release.assets)) return null
	const named = release.assets.filter((a): a is Obj => isObj(a) && a.name === HEALTH_ASSET)
	if (named.length !== 1) return null
	const a = named[0]!
	if (a.state !== 'uploaded' || a.content_type !== 'application/json') return null
	const digest = typeof a.digest === 'string' ? DIGEST.exec(a.digest) : null
	if (!digest || typeof a.size !== 'number' || !Number.isSafeInteger(a.size) || a.size <= 0 || a.size > MAX_HEALTH_BYTES) return null
	const assets = release.assets.flatMap((x) => (isObj(x) && x.state === 'uploaded' && typeof x.name === 'string' ? [x.name] : []))
	return { tag: release.tag_name, asset: { size: a.size, sha256: digest[1]! }, assets }
}

function coverage(v: unknown): Result<Coverage | null> {
	if (v === undefined || v === null) return ok(null)
	if (!isObj(v)) return fail('coverage is not an object')
	const { total, covered } = v
	if (!natInt(total) || !natInt(covered) || covered > total) return fail('coverage counts are invalid')
	return ok({ covered, total })
}

function platform(arch: string, v: unknown): Result<PlatformReport> {
	if (!isObj(v)) return fail(`platform ${arch} is not an object`)
	const cov = own(v, 'coverage')
	if (cov !== undefined && !isObj(cov)) return fail(`platform ${arch} coverage is not an object`)
	const units = coverage(cov === undefined ? undefined : own(cov, 'units'))
	if (!units.ok) return fail(`platform ${arch} units: ${units.reason}`)
	const features = coverage(cov === undefined ? undefined : own(cov, 'features'))
	if (!features.ok) return fail(`platform ${arch} features: ${features.reason}`)

	const rawTimings = own(v, 'timings')
	const timings: Timing[] = []
	if (rawTimings !== undefined && rawTimings !== null) {
		if (!isObj(rawTimings)) return fail(`platform ${arch} timings is not an object`)
		const entries = Object.entries(rawTimings)
		if (entries.length > MAX_TIMINGS) return fail(`platform ${arch} has too many timings`)
		for (const [operation, micros] of entries) {
			if (!KEY.test(operation) || typeof micros !== 'number' || !Number.isFinite(micros) || micros < 0) return fail(`platform ${arch} timing ${operation} is invalid`)
			timings.push({ operation, micros })
		}
		timings.sort((a, b) => a.operation.localeCompare(b.operation))
	}

	const fp = own(v, 'fingerprint')
	if (fp !== undefined && fp !== null && !(typeof fp === 'string' && FINGERPRINT.test(fp))) return fail(`platform ${arch} fingerprint is invalid`)
	return ok({ arch, units: units.value, features: features.value, timings, fingerprint: typeof fp === 'string' ? fp : null })
}

/** A short version-like label, from a string or a whole number; anything else is not shown. */
function label(v: unknown): string | null {
	if (natInt(v)) return String(v)
	return typeof v === 'string' && LABEL.test(v) ? v : null
}

/** The producer's `abi` is a space-separated list of `name/version` tokens ("neoc-module/1 luau/740 mlua/0.12.2"); older fixtures use a number. */
const ABI = /^[A-Za-z0-9._+:@/-]+(?: [A-Za-z0-9._+:@/-]+)*$/
function abiLabel(v: unknown): string | null {
	if (natInt(v)) return String(v)
	return typeof v === 'string' && v.length <= 128 && ABI.test(v) ? v : null
}

/** The producer sends `spec` as a boolean (did the unpacked-spec check pass); older saved documents carry a bounded label. */
function specLabel(v: unknown): string | null {
	if (v === true) return 'Passed'
	if (v === false) return 'Skipped'
	return label(v)
}

function ci(v: unknown, commit: string): Result<CiReport | null> {
	if (v === null) return ok(null)
	if (!isObj(v)) return fail('ci is neither null nor an object')
	const { run_id, run_number, attempt, status, date, runtime } = v
	if (!posInt(run_id) || !posInt(run_number) || !posInt(attempt)) return fail('ci run numbers are invalid')
	if (v.commit !== commit) return fail('ci commit differs from the release commit')
	if (typeof status !== 'string' || !STATUS.test(status)) return fail('ci status is invalid')
	if (typeof date !== 'string' || date.length > 40 || !/^\d{4}-\d\d-\d\dT[\d:.]+(Z|[+-]\d\d:\d\d)$/.test(date) || Number.isNaN(Date.parse(date))) return fail('ci date is invalid')
	if (typeof runtime !== 'string' || !RUNTIME.test(runtime)) return fail('ci runtime is invalid')

	const jobs: JobResult[] = []
	const rawJobs = v.jobs
	if (!isObj(rawJobs)) return fail('ci jobs is not an object')
	const jobEntries = Object.entries(rawJobs)
	if (jobEntries.length > MAX_JOBS) return fail('ci has too many jobs')
	for (const [name, s] of jobEntries) {
		if (!text(name, 120) || typeof s !== 'string' || !STATUS.test(s)) return fail('ci job is invalid')
		jobs.push({ name, status: s })
	}

	const platforms: PlatformReport[] = []
	const rawPlatforms = v.platforms
	if (!isObj(rawPlatforms)) return fail('ci platforms is not an object')
	const platformEntries = Object.entries(rawPlatforms)
	if (platformEntries.length > MAX_PLATFORMS) return fail('ci has too many platforms')
	for (const [arch, p] of platformEntries) {
		if (!KEY.test(arch)) return fail('ci platform name is invalid')
		const parsed = platform(arch, p)
		if (!parsed.ok) return parsed
		platforms.push(parsed.value)
	}
	platforms.sort((a, b) => a.arch.localeCompare(b.arch))

	return ok({ runId: run_id, runNumber: run_number, attempt, commit, status, date, runtime, jobs, platforms })
}

/** One health document, or the reason it is refused. */
export function parseHealth(doc: unknown, expected: Expected): Result<HealthReport> {
	if (!isObj(doc)) return fail('document is not an object')
	if (doc.schema !== 1) return fail('schema is not 1')
	const repo = REPOSITORY.exec(expected.repository)
	if (!repo) return fail('the expected repository is not owner/repo')
	if (doc.repository !== expected.repository) return fail('repository does not match')
	if (!isTag(doc.version)) return fail('version is not a vX.Y.Z tag')
	if (expected.version !== undefined && doc.version !== expected.version) return fail('version does not match the release tag')
	if (typeof doc.commit !== 'string' || !COMMIT.test(doc.commit)) return fail('commit is not 40 lower-case hex')
	if (!posInt(doc.release_run_id) || !posInt(doc.release_run_attempt)) return fail('release run id or attempt is invalid')

	if (!Array.isArray(doc.packages) || doc.packages.length === 0 || doc.packages.length > MAX_PACKAGES) return fail('packages is missing, empty or too long')
	const packages: PackageFile[] = []
	const targets = new Set<string>()
	const archives = new Set<string>()
	for (const p of doc.packages) {
		if (!isObj(p)) return fail('a package is not an object')
		const { target, archive, checksum } = p
		if (typeof target !== 'string' || !TRIPLE.test(target)) return fail('a package target is not a Rust triple')
		if (typeof archive !== 'string' || !ARCHIVE.test(archive)) return fail('a package archive name is off-contract')
		if (typeof checksum !== 'string' || !CHECKSUM.test(checksum)) return fail('a package checksum name is off-contract')
		if (targets.has(target) || archives.has(archive)) return fail('packages repeat a target or an archive')
		targets.add(target)
		archives.add(archive)
		packages.push({ target, archive, checksum })
	}

	if (!('ci' in doc)) return fail('ci is missing (null is allowed, absent is not)')
	const snapshot = ci(doc.ci, doc.commit)
	if (!snapshot.ok) return snapshot

	return ok({
		repository: expected.repository,
		version: doc.version,
		commit: doc.commit,
		releaseRunId: doc.release_run_id,
		releaseRunAttempt: doc.release_run_attempt,
		neoc: label(doc.neoc),
		abi: abiLabel(doc.abi),
		spec: specLabel(doc.spec),
		packages,
		ci: snapshot.value,
	})
}

/** Parse the raw bytes of the asset: strict UTF-8 JSON, then the contract. */
export function parseHealthBytes(bytes: Uint8Array, expected: Expected): Result<HealthReport> {
	if (bytes.length === 0 || bytes.length > MAX_HEALTH_BYTES) return fail('document size is out of range')
	let doc: unknown
	try {
		doc = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
	} catch {
		return fail('document is not UTF-8 JSON')
	}
	return parseHealth(doc, expected)
}

export interface HealthLinks {
	release: string
	releaseRun: string
	/** the CI run for the exact attempt, or `null` without a CI snapshot */
	ciRun: string | null
	commit: string
	/** the canonical, uncorsed asset URL: a link, never fetched by the page */
	json: string
	packages: { target: string; archive: string; checksum: string }[]
}

/** Every link is rebuilt from the validated repository, tag and names, never taken from the document. */
export function linksFor(report: HealthReport): HealthLinks | null {
	const m = REPOSITORY.exec(report.repository)
	if (!m || !SLUG.test(m[1]!) || !SLUG.test(m[2]!) || !isTag(report.version)) return null
	const repo = `https://github.com/${report.repository}`
	const download = `${repo}/releases/download/${report.version}`
	return {
		release: `${repo}/releases/tag/${report.version}`,
		releaseRun: `${repo}/actions/runs/${report.releaseRunId}/attempts/${report.releaseRunAttempt}`,
		ciRun: report.ci ? `${repo}/actions/runs/${report.ci.runId}/attempts/${report.ci.attempt}` : null,
		commit: `${repo}/commit/${report.commit}`,
		json: `${download}/${HEALTH_ASSET}`,
		packages: report.packages.map((p) => ({ target: p.target, archive: `${download}/${p.archive}`, checksum: `${download}/${p.checksum}` })),
	}
}

/** The release asset URL the sync downloads, or `null` for an off-contract owner, repo or tag. */
export function healthAssetUrl(owner: string, repo: string, tag: unknown): string | null {
	if (!SLUG.test(owner) || !SLUG.test(repo) || !isTag(tag)) return null
	return `https://github.com/${owner}/${repo}/releases/download/${tag}/${HEALTH_ASSET}`
}

/** Percentage of a coverage figure, rounded down so 99.8% never reads as 100%. `null` when there is nothing to cover. */
export function percent(c: Coverage | null): number | null {
	if (!c || c.total === 0) return null
	return Math.floor((c.covered / c.total) * 100)
}
