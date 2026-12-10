/** Display helpers for a health report: no markup, no I/O, so they are tested like the contract. */

import { isTag, percent, type Coverage, type HealthReport, type PlatformReport, type Result } from './health-contract.ts'
import { archiveTargets, assetName } from './data/install.ts'
import { OWNER, TARGETS, type PackageEntry, type TargetId } from './data/packages.ts'

export type Tone = 'ok' | 'bad' | 'neutral'

/** `success` is good, a failed or timed-out run is bad, anything else (skipped, cancelled, ...) is neither. */
export function toneOf(status: string): Tone {
	if (status === 'success') return 'ok'
	if (status === 'failure' || status === 'timed_out' || status === 'startup_failure') return 'bad'
	return 'neutral'
}

export const statusLabel = (status: string) => status.replace(/_/g, ' ')
/** A CI job name as displayed: the runtime is written neoc, whatever case the workflow used. The report keeps the name as the build named it. */
export const jobLabel = (name: string) => name.replace(/\bNeoC\b/g, 'neoc')

export function targetLabel(triple: string): string {
	return TARGETS.find((t) => t.triple === triple)?.label ?? triple
}

const ARCH_LABELS: Record<string, string> = { amd64: 'x86-64 (amd64)', arm64: 'arm64' }
export const archLabel = (arch: string) => ARCH_LABELS[arch] ?? arch

/** Microseconds, in the unit that keeps three significant figures readable. */
export function formatMicros(micros: number): string {
	if (micros >= 1_000_000) return `${(micros / 1_000_000).toFixed(2)} s`
	if (micros >= 1000) return `${(micros / 1000).toFixed(2)} ms`
	return `${micros.toFixed(micros >= 100 ? 0 : micros >= 10 ? 1 : 2)} µs`
}

export function formatCoverage(c: Coverage | null): string {
	const p = percent(c)
	return c && p !== null ? `${c.covered} / ${c.total} · ${p}%` : 'not reported'
}

/** The lowest coverage across platforms, so one weak architecture is never hidden by a strong one. */
export function lowest(coverages: (Coverage | null)[]): { coverage: Coverage; percent: number } | null {
	let worst: { coverage: Coverage; percent: number } | null = null
	for (const c of coverages) {
		const p = percent(c)
		if (c && p !== null && (!worst || p < worst.percent)) worst = { coverage: c, percent: p }
	}
	return worst
}

/**
 * Do the report's package pairs match what the catalogue expects? Each target must be one the
 * entry builds for, the archive must carry the exact name `neoc-<library>-<version>-<triple>.tar.gz`
 * and the checksum the same name plus `.sha256`. With `assets` (the release API's asset names),
 * both files must also exist on the release. A fewer-than-curated list is fine: a historical
 * release may hold a single pair.
 */
export function verifyPackages(
	report: Pick<HealthReport, 'version' | 'packages'>,
	entry: Pick<PackageEntry, 'library' | 'targets'>,
	assets?: Iterable<string>,
): Result<null> {
	const names = assets ? new Set(assets) : null
	const version = report.version.replace(/^v/, '')
	for (const pkg of report.packages) {
		const target = TARGETS.find((t) => t.triple === pkg.target)
		if (!target || !entry.targets.includes(target.id)) return { ok: false, reason: `${pkg.target} is not a target of ${entry.library}` }
		const archive = assetName(entry.library, version, pkg.target)
		if (pkg.archive !== archive) return { ok: false, reason: `archive ${pkg.archive} is not ${archive}` }
		if (pkg.checksum !== `${archive}.sha256`) return { ok: false, reason: `checksum ${pkg.checksum} is not ${archive}.sha256` }
		if (names && (!names.has(pkg.archive) || !names.has(pkg.checksum))) return { ok: false, reason: `${pkg.archive} or its checksum is not an asset of the release` }
	}
	return { ok: true, value: null }
}

export interface BenchBar {
	arch: string
	micros: number | null
	/** 0..100, relative to the slowest architecture for this operation; `null` without a measurement */
	width: number | null
}

export interface BenchRow {
	operation: string
	bars: BenchBar[]
}

/**
 * One row per operation, one bar per architecture. Operations differ by orders of magnitude,
 * so each row is normalised to its own slowest measurement: bars compare architectures,
 * never operations, and the real duration is always printed beside the bar.
 */
export function benchmarkRows(platforms: PlatformReport[]): BenchRow[] {
	const operations = [...new Set(platforms.flatMap((p) => p.timings.map((t) => t.operation)))].sort()
	return operations.map((operation) => {
		const values = platforms.map((p) => p.timings.find((t) => t.operation === operation)?.micros ?? null)
		const max = Math.max(0, ...values.filter((v): v is number => v !== null))
		return {
			operation,
			bars: platforms.map((p, i) => {
				const micros = values[i]!
				return { arch: p.arch, micros, width: micros === null ? null : max === 0 ? 0 : Math.max(2, (micros / max) * 100) }
			}),
		}
	})
}

/** The neoc a release was tested against: the report's own, only for the release being shown. `null` leaves the curated floor in place. */
export function testedNeoc(report: Pick<HealthReport, 'version' | 'neoc'> | null | undefined, version: string | null): string | null {
	return report?.neoc && version !== null && report.version === `v${version}` ? report.neoc : null
}

export interface ResolvedRelease {
	/** where the answer came from: the live release, the verified build-time report, or the curated list */
	source: 'live' | 'report' | 'curated' | 'none'
	version: string | null
	/** link to the release page; `null` when there is no release to point at */
	url: string | null
	/** targets with a verified archive and checksum; `null` when only the curated list can say */
	targets: TargetId[] | null
	/** the neoc this release was tested against, when a report for exactly this release says so */
	tested: string | null
}

/** `vX.Y.Z` as a number tuple; both sides have passed `isTag`, so the parse is exact. */
const tuple = (tag: string) => tag.slice(1).split('.').map(Number) as [number, number, number]

function newer(a: string, b: string): boolean {
	const [x, y] = [tuple(a), tuple(b)]
	for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i]! > y[i]!
	return false
}

/**
 * Which release the page speaks of, in order of trust: the live stable release tag, else the
 * version of the verified, synced health report, else the curated version. A live tag that
 * is not a plain `vX.Y.Z` is not trusted and falls through, as is a curated version that is not
 * one, so no unvalidated text reaches a link or a shell command. A cached live release that is
 * older than the compiled report never hides it; at the same tag the live asset list decides.
 *
 * `targets` is only ever evidence: a live release's own pairs or the report's verified pairs.
 * The curated version carries no archive evidence, so its `targets` is `null` and the page
 * offers nothing to download.
 */
export function resolveRelease(
	entry: Pick<PackageEntry, 'library' | 'repo' | 'releasedVersion'>,
	live: { tag: string; url: string; assets: { name: string }[] } | null,
	report: Pick<HealthReport, 'version' | 'neoc' | 'packages'> | null | undefined,
): ResolvedRelease {
	const liveOk = live && isTag(live.tag) ? live : null
	const reportOk = report && isTag(report.version) ? report : null
	if (liveOk && !(reportOk && newer(reportOk.version, liveOk.tag))) {
		const version = liveOk.tag.slice(1)
		return {
			source: 'live',
			version,
			url: liveOk.url,
			targets: archiveTargets(entry.library, version, liveOk.assets.map((a) => a.name)),
			tested: testedNeoc(report, version),
		}
	}
	if (reportOk) {
		const version = reportOk.version.slice(1)
		return {
			source: 'report',
			version,
			url: `https://github.com/${OWNER}/${entry.repo}/releases/tag/${reportOk.version}`,
			targets: TARGETS.filter((t) => reportOk.packages.some((p) => p.target === t.triple)).map((t) => t.id),
			tested: testedNeoc(report, version),
		}
	}
	if (entry.releasedVersion && isTag(`v${entry.releasedVersion}`)) {
		return {
			source: 'curated',
			version: entry.releasedVersion,
			url: `https://github.com/${OWNER}/${entry.repo}/releases/tag/v${entry.releasedVersion}`,
			targets: null,
			tested: null,
		}
	}
	return { source: 'none', version: null, url: null, targets: null, tested: null }
}

/** The "tested with" rows of a report. Only what the report states is shown, and a runtime equal to the neoc is not repeated. */
export function testedWith(report: Pick<HealthReport, 'neoc' | 'abi' | 'spec'> & { ci: { runtime: string | null } | null }): [string, string][] {
	const rows: [string, string | null][] = [
		['neoc', report.neoc],
		['Runtime', report.ci?.runtime && report.ci.runtime !== report.neoc ? report.ci.runtime : null],
		['ABI', report.abi],
		['Spec', report.spec],
	]
	return rows.filter((x): x is [string, string] => x[1] !== null && x[1] !== undefined)
}
